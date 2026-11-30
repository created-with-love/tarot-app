import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { AdminOnly, AuthUser, CurrentUser, Public } from '../common/decorators';
import { InvitesService } from './invites.service';

class CreateInviteDto {
  @IsOptional() @IsInt() @Min(1) @Max(1000) maxUses?: number;
  @IsOptional() @IsInt() @Min(1) @Max(365) expiresInDays?: number;
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}

@Controller('invites')
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get(':token')
  async check(@Param('token') token: string) {
    return { valid: await this.invites.isValid(token) };
  }

  @AdminOnly()
  @Post()
  async create(@Body() dto: CreateInviteDto, @CurrentUser() user: AuthUser) {
    const inv = await this.invites.create({ ...dto, createdById: user.id });
    return { token: inv.token, maxUses: inv.maxUses, expiresAt: inv.expiresAt };
  }
}
