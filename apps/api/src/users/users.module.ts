import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Patch,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { clearAuthCookies } from '../auth/cookies';
import { zodiacSign, type PublicUser } from '@tarot/shared';
import { IsBoolean, IsISO8601, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/decorators';
import type { User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { tr } from '../common/i18n';

class DeleteMeDto {
  /** The user types their email to confirm. */
  @IsString() confirmEmail!: string;
}

class UpdateMeDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) name?: string;
  /** "YYYY-MM-DD" or null to clear */
  @IsOptional() @IsISO8601({ strict: true }) birthDate?: string | null;
  @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) birthTime?: string | null;
  @IsOptional() @IsBoolean() onboarded?: boolean;
}

export function toPublicUser(u: User): PublicUser {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    birthDate: u.birthDate ? u.birthDate.toISOString().slice(0, 10) : null,
    birthTime: u.birthTime,
    zodiacSign: u.zodiacSign,
    role: u.role,
    onboarded: !!u.onboardedAt,
  };
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async get(id: string) {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u) throw new NotFoundException();
    return u;
  }

  /** Deletes the account with its readings and keys (cascade). */
  async remove(id: string, confirmEmail: string) {
    const u = await this.get(id);
    if (u.email !== confirmEmail.trim().toLowerCase()) {
      throw new BadRequestException(tr('Email не збігається. Введіть email свого акаунта', 'The email doesn’t match. Enter your account’s email'));
    }
    await this.prisma.user.delete({ where: { id } });
  }

  async update(id: string, dto: UpdateMeDto) {
    const birthDate = dto.birthDate === undefined ? undefined : dto.birthDate;
    const u = await this.prisma.user.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        ...(birthDate !== undefined && {
          birthDate: birthDate ? new Date(`${birthDate.slice(0, 10)}T00:00:00Z`) : null,
          zodiacSign: birthDate ? zodiacSign(birthDate.slice(0, 10)) : null,
        }),
        ...(dto.birthTime !== undefined && { birthTime: dto.birthTime }),
        ...(dto.onboarded && { onboardedAt: new Date() }),
      },
    });
    return u;
  }
}

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    return toPublicUser(await this.users.get(user.id));
  }

  @Patch('me')
  async updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return toPublicUser(await this.users.update(user.id, dto));
  }

  @Delete('me')
  @HttpCode(204)
  async deleteMe(@CurrentUser() user: AuthUser, @Body() dto: DeleteMeDto, @Res({ passthrough: true }) res: Response) {
    await this.users.remove(user.id, dto.confirmEmail);
    clearAuthCookies(res);
  }
}

@Module({ controllers: [UsersController], providers: [UsersService], exports: [UsersService] })
export class UsersModule {}
