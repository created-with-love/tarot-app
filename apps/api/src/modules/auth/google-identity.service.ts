import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import { tr } from '../../common/i18n';

export interface GoogleProfile {
  googleId: string;
  email: string;
  name: string;
}

/** Verifies "Sign in with Google" ID tokens against our OAuth client id. */
@Injectable()
export class GoogleIdentityService {
  private readonly client = new OAuth2Client();
  readonly clientId: string | undefined;

  constructor(config: ConfigService) {
    this.clientId = config.get<string>('GOOGLE_CLIENT_ID') || undefined;
  }

  /** @throws when Google sign-in is not configured, the token is invalid, or the email is unverified. */
  async verify(credential: string): Promise<GoogleProfile> {
    if (!this.clientId) {
      throw new BadRequestException(tr('Вхід через Google не налаштовано', 'Google sign-in is not configured'));
    }
    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.client.verifyIdToken({ idToken: credential, audience: this.clientId });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException(
        tr('Не вдалося підтвердити вхід через Google', 'Could not verify the Google sign-in'),
      );
    }
    if (!payload?.sub || !payload.email || !payload.email_verified) {
      throw new UnauthorizedException(
        tr('Google-акаунт без підтвердженого email', 'This Google account has no verified email'),
      );
    }
    const email = payload.email.toLowerCase();
    return {
      googleId: payload.sub,
      email,
      name: (payload.given_name || payload.name || email.split('@')[0]).slice(0, 60),
    };
  }
}
