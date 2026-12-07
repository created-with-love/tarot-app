import { Body, Controller, Delete, Get, HttpCode, Patch, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { PublicUser } from '@tarot/shared';
import { clearAuthCookies } from '../auth/auth-cookies';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { DeleteMeDto } from './dto/delete-me.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { toPublicUser } from './users.mapper';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  async me(@CurrentUser() user: AuthUser): Promise<PublicUser> {
    return toPublicUser(await this.users.get(user.id));
  }

  @Patch('me')
  async updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto): Promise<PublicUser> {
    return toPublicUser(await this.users.update(user.id, dto));
  }

  @Delete('me')
  @HttpCode(204)
  async deleteMe(
    @CurrentUser() user: AuthUser,
    @Body() dto: DeleteMeDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.users.remove(user.id, dto.confirmEmail);
    clearAuthCookies(res);
  }
}
