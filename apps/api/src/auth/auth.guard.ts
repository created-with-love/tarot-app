import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { AuthUser, IS_PUBLIC, ROLES } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { ACCESS_COOKIE } from './cookies';
import { tr } from '../common/i18n';

/**
 * Global guard: every route requires a valid access-token cookie
 * unless it is marked with @Public().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = req.cookies?.[ACCESS_COOKIE] as string | undefined;
    if (!token) throw new UnauthorizedException();

    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; role: AuthUser['role'] }>(token);
      req.user = { id: payload.sub, role: payload.role };
    } catch {
      throw new UnauthorizedException();
    }

    const roles = this.reflector.getAllAndOverride<string[] | undefined>(ROLES, targets);
    if (roles) {
      // Role-protected routes check the current role in the DB, not the one baked
      // into the (up to 15 min old) access token, so role changes apply at once.
      const u = await this.prisma.user.findUnique({ where: { id: req.user.id }, select: { role: true } });
      if (!u || !roles.includes(u.role)) throw new ForbiddenException(tr('Недостатньо прав', 'Not allowed'));
    }
    return true;
  }
}
