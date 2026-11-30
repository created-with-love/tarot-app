import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AiModule } from './ai/ai.service';
import { AuthModule } from './auth/auth.module';
import { Public } from './common/decorators';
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
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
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
