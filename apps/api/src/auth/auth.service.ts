import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { InvitesService } from '../invites/invites.service';
import { PrismaService } from '../prisma/prisma.service';
import type { User } from '../generated/prisma/client';
import { ACCESS_TTL_SEC, REFRESH_TTL_SEC } from './cookies';
import { LoginDto, RegisterDto } from './auth.dto';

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
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await argon2.hash(dto.password);

    const user = await this.prisma.$transaction(async (tx) => {
      if (await tx.user.findUnique({ where: { email } })) {
        throw new ConflictException('Цей email вже зареєстровано');
      }
      const invite = await this.invites.consume(dto.inviteToken, tx);
      if (!invite) throw new ForbiddenException('Запрошення недійсне або вже використане');
      // The very first account (registered via the bootstrap invite) is the admin.
      const isFirst = (await tx.user.count()) === 0;
      return tx.user.create({
        data: {
          email,
          passwordHash,
          name: dto.name.trim(),
          invitedById: invite.id,
          role: isFirst ? 'ADMIN' : 'USER',
        },
      });
    });
    return this.issueTokens(user);
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    // Same error for unknown email and wrong password.
    if (!user || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Невірний email або пароль');
    }
    return this.issueTokens(user);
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
