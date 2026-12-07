import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule, type ThrottlerModuleOptions } from '@nestjs/throttler';
import { validateEnv } from './config/env.validation';
import { PrismaModule } from './infrastructure/database/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { InvitesModule } from './modules/invites/invites.module';
import { KeysModule } from './modules/keys/keys.module';
import { ReadingsModule } from './modules/readings/readings.module';
import { UsersModule } from './modules/users/users.module';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** 120 requests a minute per IP by default; sensitive routes tighten it with @Throttle(). */
function throttlerOptions(config: ConfigService): ThrottlerModuleOptions {
  // For local E2E runs only: every test signs up from 127.0.0.1.
  const skipLocal = config.get<string>('THROTTLE_SKIP_LOCAL') === '1';
  return {
    throttlers: [{ ttl: 60_000, limit: 120 }],
    skipIf: (ctx) => skipLocal && LOOPBACK.has(ctx.switchToHttp().getRequest<{ ip?: string }>().ip ?? ''),
  };
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRootAsync({ inject: [ConfigService], useFactory: throttlerOptions }),
    PrismaModule,
    HealthModule,
    AuthModule,
    InvitesModule,
    UsersModule,
    KeysModule,
    ReadingsModule,
  ],
  // Registered before AuthModule's guard, so rate limiting runs before authentication.
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
