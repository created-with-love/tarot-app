import { Body, Controller, Get, HttpCode, Ip, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthUser, CurrentUser, Public } from '../common/decorators';
import { GoogleLoginDto, LoginDto, RegisterDto } from './auth.dto';
import { AuthService } from './auth.service';
import { clearAuthCookies, REFRESH_COOKIE, setAuthCookies } from './cookies';
import { TurnstileService } from './turnstile.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly turnstile: TurnstileService,
  ) {}

  /** Public settings the login/registration pages need. */
  @Public()
  @Get('config')
  config() {
    return {
      registration: this.auth.registrationMode,
      googleClientId: this.auth.googleClientId ?? null,
      turnstileSiteKey: this.turnstile.enabled ? this.turnstile.siteKey : null,
    };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('google')
  async google(@Body() dto: GoogleLoginDto, @Res({ passthrough: true }) res: Response) {
    const t = await this.auth.google(dto.credential, dto.inviteToken);
    setAuthCookies(res, t.access, t.refresh);
    return { ok: true };
  }

  /**
   * Google Identity Services in redirect mode (touch devices): Google POSTs a form here with
   * `credential` and `g_csrf_token`. We check the double-submit CSRF cookie, sign the user in and
   * send them back into the app. The popup flow is unreliable on mobile (it ends on a blank tab).
   * The invite token, if any, comes from a short-lived cookie set by the sign-up page.
   */
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('google/redirect')
  async googleRedirect(@Req() req: Request, @Res() res: Response) {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const credential = typeof body.credential === 'string' ? body.credential : '';
    const csrfBody = typeof body.g_csrf_token === 'string' ? body.g_csrf_token : '';
    const csrfCookie = req.cookies?.g_csrf_token as string | undefined;
    const invite = req.cookies?.gsi_invite as string | undefined;
    res.clearCookie('gsi_invite', { path: '/api/auth' });
    try {
      // If the browser sent the cookie, it must match the form field (login-CSRF protection).
      if (!credential || !csrfBody || (csrfCookie !== undefined && csrfCookie !== csrfBody)) {
        throw new Error('bad google redirect payload');
      }
      const t = await this.auth.google(credential, invite || undefined);
      setAuthCookies(res, t.access, t.refresh);
      res.redirect(303, '/');
    } catch {
      res.redirect(303, '/login?error=google');
    }
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  async register(@Body() dto: RegisterDto, @Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    const t = await this.auth.register(dto, ip);
    setAuthCookies(res, t.access, t.refresh);
    return { ok: true };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  async login(@Body() dto: LoginDto, @Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    const t = await this.auth.login(dto, ip);
    setAuthCookies(res, t.access, t.refresh);
    return { ok: true };
  }

  @Public()
  @HttpCode(200)
  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      const t = await this.auth.refresh(req.cookies?.[REFRESH_COOKIE] as string | undefined);
      setAuthCookies(res, t.access, t.refresh);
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
