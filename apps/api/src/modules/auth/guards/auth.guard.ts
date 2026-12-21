import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { tr } from '../../../common/i18n';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { ACCESS_COOKIE } from '../auth.constants';
import type { AuthUser } from '../auth-user';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { TokensService } from '../tokens.service';

/**
 * Global guard (registered in AuthModule): every route requires a valid access-token
 * cookie unless it is marked with @Public(). Routes with @Roles()/@AdminOnly() also
 * need the role.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly tokens: TokensService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = (req.cookies as Record<string, string | undefined> | undefined)?.[ACCESS_COOKIE];
    req.user = await this.tokens.verifyAccess(token);

    const roles = this.reflector.getAllAndOverride<AuthUser['role'][] | undefined>(ROLES_KEY, targets);
    if (roles) {
      // Role-protected routes check the current role in the DB, not the one baked
      // into the (up to 15 min old) access token, so role changes apply at once.
      const u = await this.prisma.user.findUnique({ where: { id: req.user.id }, select: { role: true } });
      if (u?.role === 'GUEST' && !roles.includes('GUEST')) {
        throw new ForbiddenException(
          tr(
            'Це доступно після реєстрації — вона безкоштовна, а ваше гадання збережеться.',
            'This is available once you sign up — it’s free, and your reading will be kept.',
          ),
        );
      }
      if (!u || !roles.includes(u.role)) throw new ForbiddenException(tr('Недостатньо прав', 'Not allowed'));
    }
    return true;
  }
}
