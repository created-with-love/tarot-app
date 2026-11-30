import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AiModule } from './ai/ai.service';
import { AuthModule } from './auth/auth.module';
import { Public } from './common/decorators';
import { InvitesModule } from './invites/invites.module';
import { PrismaModule, PrismaService } from './prisma/prisma.service';
import { ReadingsModule } from './readings/readings.controller';
import { UsersModule } from './users/users.module';

@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Pinged by the keep-alive cron so the free Render instance stays awake. */
  @Public()
  @Get()
  async health() {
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
    ReadingsModule,
  ],
  controllers: [HealthController],
  // Throttler runs before AuthGuard (registered in AuthModule).
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
