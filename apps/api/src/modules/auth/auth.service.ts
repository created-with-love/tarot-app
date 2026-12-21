import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { tr } from '../../common/i18n';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { Tx } from '../../infrastructure/database/transaction';
import { InvitesService } from '../invites/invites.service';
import { GUEST_TTL_SEC } from './auth.constants';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { GoogleIdentityService } from './google-identity.service';
import { hashPassword, verifyPassword } from './password';
import { TokensService, type TokenPair } from './tokens.service';
import { TurnstileService } from './turnstile.service';

export type RegistrationMode = 'open' | 'invite';

/** The very first account becomes the admin (guests don't count). */
const roleForNewUser = async (tx: Tx) =>
  (await tx.user.count({ where: { role: { not: 'GUEST' } } })) === 0 ? 'ADMIN' : 'USER';

/**
 * Guests need a unique email (the column is required). `.invalid` is reserved (RFC 2606): no one can own or sign up
 * with such an address, and nothing is ever sent to it.
 */
const GUEST_EMAIL_DOMAIN = '@guest.arcana.invalid';

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export interface GuestSession extends TokenPair {
  /** Signed guest id for GUEST_COOKIE: lets a later sign-up or sign-in take the guest's readings. */
  claim: string;
}

/** Sign-up and sign-in flows. Every successful flow ends in a fresh token pair. */
@Injectable()
export class AuthService {
  readonly registrationMode: RegistrationMode;
  /** Guest sessions that may start per 24h across all visitors (0 = guest mode off). */
  private readonly guestDailyCap: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokensService,
    private readonly invites: InvitesService,
    private readonly turnstile: TurnstileService,
    private readonly googleIdentity: GoogleIdentityService,
    config: ConfigService,
  ) {
    this.registrationMode = config.get<string>('REGISTRATION_MODE') === 'invite' ? 'invite' : 'open';
    this.guestDailyCap = config.get<number>('GUEST_DAILY_CAP') ?? 0;
  }

  /** Guests are offered only with open registration: a guest who likes it must be able to sign up. */
  get guestMode(): boolean {
    return this.registrationMode === 'open' && this.guestDailyCap > 0;
  }

  get googleClientId(): string | undefined {
    return this.googleIdentity.clientId;
  }

  async register(dto: RegisterDto, ip?: string, guestId?: string | null): Promise<TokenPair> {
    await this.turnstile.verify(dto.captcha, ip);
    const email = normalizeEmail(dto.email);
    if (email.endsWith(GUEST_EMAIL_DOMAIN)) {
      throw new ForbiddenException(tr('Цю адресу не можна використати', 'This address cannot be used'));
    }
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
      const created = await tx.user.create({
        data: { email, passwordHash, name: dto.name.trim(), invitedById, role: await roleForNewUser(tx) },
      });
      await this.claimGuest(tx, guestId, created.id);
      return created;
    });
    return this.tokens.issue(user);
  }

  async login(dto: LoginDto, ip?: string, guestId?: string | null): Promise<TokenPair> {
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
    if (guestId) await this.prisma.$transaction((tx) => this.claimGuest(tx, guestId, user.id));
    return this.tokens.issue(user);
  }

  /**
   * "Sign in with Google": logs in the matching account, links an existing account
   * by its (Google-verified) email, or creates a new one.
   */
  async google(credential: string, inviteToken?: string, guestId?: string | null): Promise<TokenPair> {
    const { googleId, email, name } = await this.googleIdentity.verify(credential);

    const user = await this.prisma.$transaction(async (tx) => {
      const account = await this.googleAccount(tx, { googleId, email, name }, inviteToken);
      await this.claimGuest(tx, guestId, account.id);
      return account;
    });
    return this.tokens.issue(user);
  }

  /**
   * "Try without an account": a guest user who can make one reading (ReadingLimitsService) and nothing else
   * (`@MembersOnly()` routes). At most GUEST_DAILY_CAP guests start per 24h, so the shared AI key can't be drained
   * through guest sessions; expired guests are swept here too, as no job runs on a schedule.
   */
  async guest(captcha: string | undefined, ip?: string, currentGuestId?: string | null): Promise<GuestSession> {
    if (!this.guestMode) throw new ForbiddenException(tr('Гостьовий режим вимкнено', 'Guest mode is off'));
    await this.turnstile.verify(captcha, ip);
    // Already a guest in this browser (back on the sign-in page): resume that guest, so their reading isn't orphaned.
    const current = currentGuestId
      ? await this.prisma.user.findFirst({ where: { id: currentGuestId, role: 'GUEST' } })
      : null;
    const user =
      current ??
      (await this.prisma.$transaction(async (tx) => {
        // One cap for everyone: serialize guest starts so parallel requests can't all pass the count.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('guest-sessions'))`;
        const now = Date.now();
        await tx.user.deleteMany({ where: { role: 'GUEST', createdAt: { lt: new Date(now - GUEST_TTL_SEC * 1000) } } });
        const started = await tx.user.count({
          where: { role: 'GUEST', createdAt: { gte: new Date(now - 24 * 3600_000) } },
        });
        if (started >= this.guestDailyCap) {
          throw new HttpException(
            tr(
              'Гостьові гадання на сьогодні закінчились. Зареєструйтесь — це безкоштовно і дає 3 гадання на добу.',
              'Guest readings are used up for today. Sign up — it’s free and gives you 3 readings a day.',
            ),
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        return tx.user.create({
          data: { email: `guest-${randomUUID()}${GUEST_EMAIL_DOMAIN}`, name: '', role: 'GUEST' },
        });
      }));
    const [pair, claim] = await Promise.all([this.tokens.issue(user), this.tokens.issueGuestClaim(user.id)]);
    return { ...pair, claim };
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

  /** Finds the Google user, links an existing account by its (Google-verified) email, or creates one. */
  private async googleAccount(tx: Tx, id: { googleId: string; email: string; name: string }, inviteToken?: string) {
    const byGoogle = await tx.user.findUnique({ where: { googleId: id.googleId } });
    if (byGoogle) return byGoogle;
    const byEmail = await tx.user.findUnique({ where: { email: id.email } });
    if (byEmail) return tx.user.update({ where: { id: byEmail.id }, data: { googleId: id.googleId } });
    const invitedById = await this.useInvite(inviteToken, tx);
    return tx.user.create({
      data: { email: id.email, googleId: id.googleId, name: id.name, invitedById, role: await roleForNewUser(tx) },
    });
  }

  /**
   * Moves a guest's readings into the account they just signed up or signed in with, then deletes the guest.
   * Only a user that is still a GUEST is taken: a stale or replayed claim for anyone else changes nothing.
   */
  private async claimGuest(tx: Tx, guestId: string | null | undefined, userId: string): Promise<void> {
    if (!guestId || guestId === userId) return;
    const guest = await tx.user.findFirst({ where: { id: guestId, role: 'GUEST' }, select: { id: true } });
    if (!guest) return;
    await tx.reading.updateMany({ where: { userId: guest.id }, data: { userId } });
    await tx.user.delete({ where: { id: guest.id } });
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
