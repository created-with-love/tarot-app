import type { Request, Response } from 'express';

// The real services pull in @nestjs/config (ESM-only), which Jest can't load; the controller only needs their shape.
jest.mock('./auth.service', () => ({ AuthService: class {} }));
jest.mock('./turnstile.service', () => ({ TurnstileService: class {} }));
import { AuthController } from './auth.controller';
import type { AuthService } from './auth.service';
import type { TokensService } from './tokens.service';
import type { TurnstileService } from './turnstile.service';

/** Redirect-mode Google sign-in (mobile): Google POSTs the credential as a form. */
describe('AuthController.googleRedirect', () => {
  const tokens = { access: 'acc', refresh: 'ref' };
  const make = () => {
    const auth = { google: jest.fn().mockResolvedValue(tokens) } as unknown as AuthService & { google: jest.Mock };
    const tokensService = { verifyGuestClaim: jest.fn().mockResolvedValue(null) } as unknown as TokensService;
    const ctrl = new AuthController(auth, {} as TurnstileService, tokensService);
    const res = { cookie: jest.fn(), clearCookie: jest.fn(), redirect: jest.fn() } as unknown as Response & {
      cookie: jest.Mock;
      redirect: jest.Mock;
    };
    return { auth, ctrl, res };
  };
  const req = (body: Record<string, string>, cookies: Record<string, string> = {}) =>
    ({ body, cookies }) as unknown as Request;

  it('signs in, sets the auth cookies and redirects home', async () => {
    const { auth, ctrl, res } = make();
    await ctrl.googleRedirect(
      req({ credential: 'id-token', g_csrf_token: 'x' }, { g_csrf_token: 'x', gsi_invite: 'inv' }),
      res,
    );
    expect(auth.google).toHaveBeenCalledWith('id-token', 'inv', null);
    expect(res.cookie).toHaveBeenCalledWith('at', 'acc', expect.anything());
    expect(res.redirect).toHaveBeenCalledWith(303, '/');
  });

  it('rejects a CSRF mismatch without signing in', async () => {
    const { auth, ctrl, res } = make();
    await ctrl.googleRedirect(req({ credential: 'id-token', g_csrf_token: 'evil' }, { g_csrf_token: 'x' }), res);
    expect(auth.google).not.toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith(303, '/login?error=google');
  });

  it('an invalid Google token sends the user back to the login page', async () => {
    const { auth, ctrl, res } = make();
    auth.google.mockRejectedValue(new Error('bad token'));
    await ctrl.googleRedirect(req({ credential: 'id-token', g_csrf_token: 'x' }), res);
    expect(res.cookie).not.toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith(303, '/login?error=google');
  });
});
