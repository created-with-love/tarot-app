import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { User } from '../../generated/prisma/client';
import { ACCESS_TTL_SEC, REFRESH_TTL_SEC } from './auth.constants';
import type { AuthUser } from './auth-user';

/** Short-lived; carries the role so most requests need no DB lookup. */
interface AccessPayload {
  sub: string;
  role: AuthUser['role'];
}

/** Long-lived; `v` must equal User.tokenVersion, so bumping it revokes every refresh token. */
interface RefreshPayload {
  sub: string;
  v: number;
}

export interface TokenPair {
  access: string;
  refresh: string;
}

/**
 * Signs and verifies the two JWTs. Access and refresh tokens use different secrets,
 * so a leaked access secret cannot mint refresh tokens.
 */
@Injectable()
export class TokensService {
  private readonly refreshSecret: string;

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.refreshSecret = config.getOrThrow<string>('JWT_REFRESH_SECRET');
  }

  async issue(user: Pick<User, 'id' | 'role' | 'tokenVersion'>): Promise<TokenPair> {
    const access: AccessPayload = { sub: user.id, role: user.role };
    const refresh: RefreshPayload = { sub: user.id, v: user.tokenVersion };
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(access, { expiresIn: ACCESS_TTL_SEC }),
      this.jwt.signAsync(refresh, { expiresIn: REFRESH_TTL_SEC, secret: this.refreshSecret }),
    ]);
    return { access: accessToken, refresh: refreshToken };
  }

  /** @throws UnauthorizedException on a missing, expired or forged token. */
  async verifyAccess(token: string | undefined): Promise<AuthUser> {
    if (!token) throw new UnauthorizedException();
    try {
      const payload = await this.jwt.verifyAsync<AccessPayload>(token);
      return { id: payload.sub, role: payload.role };
    } catch {
      throw new UnauthorizedException();
    }
  }

  /** @throws UnauthorizedException on a missing, expired or forged token. */
  async verifyRefresh(token: string | undefined): Promise<RefreshPayload> {
    if (!token) throw new UnauthorizedException();
    try {
      return await this.jwt.verifyAsync<RefreshPayload>(token, { secret: this.refreshSecret });
    } catch {
      throw new UnauthorizedException();
    }
  }
}
