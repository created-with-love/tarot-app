import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import { InvitesService } from '../invites/invites.service';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma, User } from '../generated/prisma/client';
import { ACCESS_TTL_SEC, REFRESH_TTL_SEC } from './cookies';
import { LoginDto, RegisterDto } from './auth.dto';
import { TurnstileService } from './turnstile.service';
import { tr } from '../common/i18n';

type Tx = Prisma.TransactionClient;

/**
 * OWASP's minimum for argon2id (19 MiB, 2 passes). The library default (64 MiB)
 * could exhaust the 512 MB free instance under a burst of sign-ins.
 * Existing hashes keep verifying: their parameters are stored in the hash.
 */
const ARGON2_OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

/** The very first account becomes the admin. */
const firstUserRole = async (tx: Tx) => ((await tx.user.count()) === 0 ? 'ADMIN' : 'USER') as 'ADMIN' | 'USER';

interface RefreshPayload {
  sub: string;
  v: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly invites: InvitesService,
    private readonly turnstile: TurnstileService,
  ) {}

  private readonly googleClient = new OAuth2Client();

  get registrationMode(): 'open' | 'invite' {
    return this.config.get<string>('REGISTRATION_MODE') === 'invite' ? 'invite' : 'open';
  }

  get googleClientId(): string | undefined {
    return this.config.get<string>('GOOGLE_CLIENT_ID') || undefined;
  }

  async register(dto: RegisterDto, ip?: string) {
    await this.turnstile.verify(dto.captcha, ip);
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await argon2.hash(dto.password, ARGON2_OPTIONS);

    const user = await this.prisma.$transaction(async (tx) => {
      if (await tx.user.findUnique({ where: { email } })) {
        throw new ConflictException(
          tr(
            'Цей email вже зареєстровано. Увійдіть або скористайтеся входом через Google',
            'This email is already registered. Sign in, or use Sign in with Google',
          ),
        );
      }
      const inviteId = await this.useInvite(dto.inviteToken, tx);
      return tx.user.create({
        data: { email, passwordHash, name: dto.name.trim(), invitedById: inviteId, role: await firstUserRole(tx) },
      });
    });
    return this.issueTokens(user);
  }

  async login(dto: LoginDto, ip?: string) {
    await this.turnstile.verify(dto.captcha, ip);
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    if (user && !user.passwordHash) {
      throw new UnauthorizedException(
        tr('Цей акаунт створено через Google — натисніть «Увійти через Google»', 'This account was created with Google — use “Sign in with Google”'),
      );
    }
    // Same error for unknown email and wrong password.
    if (!user || !(await argon2.verify(user.passwordHash!, dto.password))) {
      throw new UnauthorizedException(tr('Невірний email або пароль', 'Wrong email or password'));
    }
    return this.issueTokens(user);
  }

  /**
   * "Sign in with Google": verifies the Google ID token, then logs in the
   * matching account, links it by verified email, or creates a new one.
   */
  async google(credential: string, inviteToken?: string) {
    const clientId = this.googleClientId;
    if (!clientId) throw new BadRequestException(tr('Вхід через Google не налаштовано', 'Google sign-in is not configured'));
    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.googleClient.verifyIdToken({ idToken: credential, audience: clientId });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException(tr('Не вдалося підтвердити вхід через Google', 'Could not verify the Google sign-in'));
    }
    if (!payload?.sub || !payload.email || !payload.email_verified) {
      throw new UnauthorizedException(tr('Google-акаунт без підтвердженого email', 'This Google account has no verified email'));
    }
    const googleId = payload.sub;
    const email = payload.email.toLowerCase();
    const name = (payload.given_name || payload.name || email.split('@')[0]).slice(0, 60);

    const user = await this.prisma.$transaction(async (tx) => {
      const byGoogle = await tx.user.findUnique({ where: { googleId } });
      if (byGoogle) return byGoogle;
      const byEmail = await tx.user.findUnique({ where: { email } });
      if (byEmail) return tx.user.update({ where: { id: byEmail.id }, data: { googleId } });
      const inviteId = await this.useInvite(inviteToken, tx);
      return tx.user.create({ data: { email, googleId, name, invitedById: inviteId, role: await firstUserRole(tx) } });
    });
    return this.issueTokens(user);
  }

  /** In invite mode an invite is required; in open mode it is optional (but still counted). */
  private async useInvite(token: string | undefined, tx: Tx): Promise<string | null> {
    if (token) {
      const invite = await this.invites.consume(token, tx);
      if (invite) return invite.id;
      if (this.registrationMode === 'invite') throw new ForbiddenException(tr('Запрошення недійсне або вже використане', 'The invite is invalid or already used'));
      return null;
    }
    if (this.registrationMode === 'invite') throw new ForbiddenException(tr('Реєстрація лише за запрошенням', 'Sign-up is by invitation only'));
    return null;
  }

  async refresh(token: string | undefined) {
    if (!token) throw new UnauthorizedException();
    let payload: RefreshPayload;
    try {
      payload = await this.jwt.verifyAsync<RefreshPayload>(token, {
        secret: this.config.getOrThrow('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException();
    }
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.tokenVersion !== payload.v) throw new UnauthorizedException();
    return this.issueTokens(user);
  }

  /** Invalidates all refresh tokens of the user (logout everywhere). */
  async revoke(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    });
  }

  private async issueTokens(user: Pick<User, 'id' | 'role' | 'tokenVersion'>) {
    const [access, refresh] = await Promise.all([
      this.jwt.signAsync({ sub: user.id, role: user.role }, { expiresIn: ACCESS_TTL_SEC }),
      this.jwt.signAsync(
        { sub: user.id, v: user.tokenVersion },
        { expiresIn: REFRESH_TTL_SEC, secret: this.config.getOrThrow('JWT_REFRESH_SECRET') },
      ),
    ]);
    return { access, refresh };
  }
}
