import { Body, Controller, Get, HttpCode, Ip, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  AUTH_COOKIE_PATH,
  GOOGLE_CSRF_COOKIE,
  GOOGLE_INVITE_COOKIE,
  GUEST_COOKIE,
  REFRESH_COOKIE,
} from './auth.constants';
import { clearAuthCookies, clearGuestCookies, setAuthCookies, setGuestCookies } from './auth-cookies';
import type { AuthUser } from './auth-user';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { GoogleLoginDto } from './dto/google-login.dto';
import { GuestDto } from './dto/guest.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { TokensService } from './tokens.service';
import { TurnstileService } from './turnstile.service';

/** Brute-force protection for the endpoints that accept credentials. */
const CREDENTIALS_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

const stringField = (obj: Record<string, unknown>, key: string) => (typeof obj[key] === 'string' ? obj[key] : '');

const cookie = (req: Request, name: string) => (req.cookies as Record<string, string | undefined> | undefined)?.[name];

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly turnstile: TurnstileService,
    private readonly tokens: TokensService,
  ) {}

  /** The guest whose readings this sign-up or sign-in should take over, if the browser is in a guest session. */
  private guestOf(req: Request): Promise<string | null> {
    return this.tokens.verifyGuestClaim(cookie(req, GUEST_COOKIE));
  }

  /** Public settings the login/registration pages need. */
  @Public()
  @Get('config')
  config() {
    return {
      registration: this.auth.registrationMode,
      googleClientId: this.auth.googleClientId ?? null,
      turnstileSiteKey: this.turnstile.enabled ? this.turnstile.siteKey : null,
      guest: this.auth.guestMode,
    };
  }

  /** "Try without an account": a guest session with one reading. */
  @Public()
  @Throttle({ default: { limit: 3, ttl: 3_600_000 } })
  @HttpCode(200)
  @Post('guest')
  async guest(@Body() dto: GuestDto, @Ip() ip: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { claim, ...pair } = await this.auth.guest(dto.captcha, ip, await this.guestOf(req));
    setAuthCookies(res, pair);
    setGuestCookies(res, claim);
    return { ok: true };
  }

  @Public()
  @Throttle(CREDENTIALS_THROTTLE)
  @HttpCode(200)
  @Post('google')
  async google(@Body() dto: GoogleLoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    setAuthCookies(res, await this.auth.google(dto.credential, dto.inviteToken, await this.guestOf(req)));
    clearGuestCookies(res);
    return { ok: true };
  }

  /**
   * Google Identity Services in redirect mode (touch devices): Google POSTs a form here with
   * `credential` and `g_csrf_token`. We check the double-submit CSRF cookie, sign the user in and
   * send them back into the app. The popup flow is unreliable on mobile (it ends on a blank tab).
   * The invite token, if any, comes from a short-lived cookie set by the sign-up page.
   */
  @Public()
  @Throttle(CREDENTIALS_THROTTLE)
  @Post('google/redirect')
  async googleRedirect(@Req() req: Request, @Res() res: Response) {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const credential = stringField(body, 'credential');
    const csrfBody = stringField(body, GOOGLE_CSRF_COOKIE);
    const csrfCookie = cookies[GOOGLE_CSRF_COOKIE];
    const invite = cookies[GOOGLE_INVITE_COOKIE];
    res.clearCookie(GOOGLE_INVITE_COOKIE, { path: AUTH_COOKIE_PATH });
    try {
      // If the browser sent the cookie, it must match the form field (login-CSRF protection).
      if (!credential || !csrfBody || (csrfCookie !== undefined && csrfCookie !== csrfBody)) {
        throw new Error('bad google redirect payload');
      }
      setAuthCookies(res, await this.auth.google(credential, invite || undefined, await this.guestOf(req)));
      clearGuestCookies(res);
      res.redirect(303, '/');
    } catch {
      res.redirect(303, '/login?error=google');
    }
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Ip() ip: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    setAuthCookies(res, await this.auth.register(dto, ip, await this.guestOf(req)));
    clearGuestCookies(res);
    return { ok: true };
  }

  @Public()
  @Throttle(CREDENTIALS_THROTTLE)
  @HttpCode(200)
  @Post('login')
  async login(@Body() dto: LoginDto, @Ip() ip: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    setAuthCookies(res, await this.auth.login(dto, ip, await this.guestOf(req)));
    clearGuestCookies(res);
    return { ok: true };
  }

  @Public()
  @HttpCode(200)
  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      const token = cookie(req, REFRESH_COOKIE);
      setAuthCookies(res, await this.auth.refresh(token));
      return { ok: true };
    } catch (e) {
      clearAuthCookies(res);
      throw e;
    }
  }

  @Public()
  @HttpCode(200)
  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    clearAuthCookies(res);
    return { ok: true };
  }

  @HttpCode(200)
  @Post('logout-all')
  async logoutAll(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) res: Response) {
    await this.auth.revoke(user.id);
    clearAuthCookies(res);
    return { ok: true };
  }
}
