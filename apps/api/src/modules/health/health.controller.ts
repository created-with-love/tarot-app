import { Controller, Get, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { PROXY_SECRET_HEADER } from '../../common/http/proxy-gate.middleware';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { Public } from '../auth/decorators/public.decorator';
import { AdminOnly } from '../auth/decorators/roles.decorator';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Pinged by the web's wake-up loader (ServerWake) when a page opens, to tell a sleeping
   * free Render instance from a broken one. Deliberately does NOT touch the database: otherwise
   * every page view would wake Neon's compute and burn through the free CU-hours.
   */
  @Public()
  @Get()
  health() {
    return { ok: true };
  }

  /** Manual check that the database is reachable. Don't put this on a cron. */
  @Public()
  @Get('db')
  async db() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { ok: true };
  }

  /**
   * What the API takes for the caller's IP — to tune TRUST_PROXY. Open it through the
   * site and compare `ip` with your real address; `ips` is the trusted chain.
   */
  @AdminOnly()
  @Get('ip')
  ip(@Req() req: Request) {
    return {
      ip: req.ip,
      ips: req.ips,
      forwardedFor: req.headers['x-forwarded-for'] ?? null,
      // Whether the web app's proxy secret arrived (the value itself is never echoed).
      proxySecretHeader: !!req.headers[PROXY_SECRET_HEADER],
      proxyGate: this.config.get<string>('PROXY_SECRET') ? 'on' : 'off',
    };
  }
}
