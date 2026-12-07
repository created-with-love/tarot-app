import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { AdminOnly } from '../auth/decorators/roles.decorator';
import { CreateInviteDto } from './dto/create-invite.dto';
import { InvitesService } from './invites.service';

@Controller('invites')
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get(':token')
  /** Lets the sign-up page say "this invite is no longer valid" before the form is filled in. */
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
