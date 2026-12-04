import { Controller, Get, Module, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AiModule } from './ai/ai.service';
import { AuthModule } from './auth/auth.module';
import { AdminOnly, Public } from './common/decorators';
import { PROXY_SECRET_HEADER } from './common/proxy-gate';
import { InvitesModule } from './invites/invites.module';
import { KeysModule } from './keys/keys.module';
import { PrismaModule, PrismaService } from './prisma/prisma.service';
import { ReadingsModule } from './readings/readings.controller';
import { UsersModule } from './users/users.module';

@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Pinged every 10 min by the keep-alive cron so the free Render instance stays
   * awake. Deliberately does NOT touch the database: otherwise Neon's compute
   * would never scale to zero and would burn through the free CU-hours.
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
      proxyGate: process.env.PROXY_SECRET ? 'on' : 'off',
    };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        // For local E2E runs only: every test signs up from 127.0.0.1.
        const skipLocal = config.get<string>('THROTTLE_SKIP_LOCAL') === '1';
        return {
          throttlers: [{ ttl: 60_000, limit: 120 }],
          skipIf: (ctx) => {
            if (!skipLocal) return false;
            const ip = ctx.switchToHttp().getRequest<{ ip?: string }>().ip ?? '';
            return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
          },
        };
      },
    }),
    PrismaModule,
    AiModule,
    AuthModule,
    InvitesModule,
    UsersModule,
    KeysModule,
    ReadingsModule,
  ],
  controllers: [HealthController],
  // Throttler runs before AuthGuard (registered in AuthModule).
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
