import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { tr } from '../../common/i18n';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { Tx } from '../../infrastructure/database/transaction';
import { InvitesService } from '../invites/invites.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { GoogleIdentityService } from './google-identity.service';
import { hashPassword, verifyPassword } from './password';
import { TokensService, type TokenPair } from './tokens.service';
import { TurnstileService } from './turnstile.service';

export type RegistrationMode = 'open' | 'invite';

/** The very first account becomes the admin. */
const roleForNewUser = async (tx: Tx) => ((await tx.user.count()) === 0 ? 'ADMIN' : 'USER');

const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** Sign-up and sign-in flows. Every successful flow ends in a fresh token pair. */
@Injectable()
export class AuthService {
  readonly registrationMode: RegistrationMode;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokensService,
    private readonly invites: InvitesService,
    private readonly turnstile: TurnstileService,
    private readonly googleIdentity: GoogleIdentityService,
    config: ConfigService,
  ) {
    this.registrationMode = config.get<string>('REGISTRATION_MODE') === 'invite' ? 'invite' : 'open';
  }

  get googleClientId(): string | undefined {
    return this.googleIdentity.clientId;
  }

  async register(dto: RegisterDto, ip?: string): Promise<TokenPair> {
    await this.turnstile.verify(dto.captcha, ip);
    const email = normalizeEmail(dto.email);
    const passwordHash = await hashPassword(dto.password);

    const user = await this.prisma.$transaction(async (tx) => {
      if (await tx.user.findUnique({ where: { email } })) {
        throw new ConflictException(
          tr(
            'Цей email вже зареєстровано. Увійдіть або скористайтеся входом через Google',
            'This email is already registered. Sign in, or use Sign in with Google',
          ),
        );
      }
      const invitedById = await this.useInvite(dto.inviteToken, tx);
      return tx.user.create({
        data: { email, passwordHash, name: dto.name.trim(), invitedById, role: await roleForNewUser(tx) },
      });
    });
    return this.tokens.issue(user);
  }

  async login(dto: LoginDto, ip?: string): Promise<TokenPair> {
    await this.turnstile.verify(dto.captcha, ip);
    const user = await this.prisma.user.findUnique({ where: { email: normalizeEmail(dto.email) } });
    if (user && !user.passwordHash) {
      throw new UnauthorizedException(
        tr(
          'Цей акаунт створено через Google — натисніть «Увійти через Google»',
          'This account was created with Google — use “Sign in with Google”',
        ),
      );
    }
    // Same error for an unknown email and a wrong password: don't reveal which emails exist.
    if (!user?.passwordHash || !(await verifyPassword(user.passwordHash, dto.password))) {
      throw new UnauthorizedException(tr('Невірний email або пароль', 'Wrong email or password'));
    }
    return this.tokens.issue(user);
  }

  /**
   * "Sign in with Google": logs in the matching account, links an existing account
   * by its (Google-verified) email, or creates a new one.
   */
  async google(credential: string, inviteToken?: string): Promise<TokenPair> {
    const { googleId, email, name } = await this.googleIdentity.verify(credential);

    const user = await this.prisma.$transaction(async (tx) => {
      const byGoogle = await tx.user.findUnique({ where: { googleId } });
      if (byGoogle) return byGoogle;
      const byEmail = await tx.user.findUnique({ where: { email } });
      if (byEmail) return tx.user.update({ where: { id: byEmail.id }, data: { googleId } });
      const invitedById = await this.useInvite(inviteToken, tx);
      return tx.user.create({ data: { email, googleId, name, invitedById, role: await roleForNewUser(tx) } });
    });
    return this.tokens.issue(user);
  }

  async refresh(token: string | undefined): Promise<TokenPair> {
    const payload = await this.tokens.verifyRefresh(token);
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.tokenVersion !== payload.v) throw new UnauthorizedException();
    return this.tokens.issue(user);
  }

  /** Invalidates all refresh tokens of the user (logout everywhere). */
  async revoke(userId: string): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
  }

  /**
   * In invite mode an invite is required; in open mode it is optional (but still counted).
   * @returns the id of the consumed invite, if any.
   */
  private async useInvite(token: string | undefined, tx: Tx): Promise<string | null> {
    const invite = token ? await this.invites.consume(token, tx) : null;
    if (invite) return invite.id;
    if (this.registrationMode === 'invite') {
      throw new ForbiddenException(
        token
          ? tr('Запрошення недійсне або вже використане', 'The invite is invalid or already used')
          : tr('Реєстрація лише за запрошенням', 'Sign-up is by invitation only'),
      );
    }
    return null;
  }
}
