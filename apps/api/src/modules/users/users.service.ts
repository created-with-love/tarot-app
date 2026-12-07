import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { zodiacSign } from '@tarot/shared';
import { tr } from '../../common/i18n';
import type { User } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { UpdateMeDto } from './dto/update-me.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async get(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException();
    return user;
  }

  async update(id: string, dto: UpdateMeDto): Promise<User> {
    const birthDate = dto.birthDate?.slice(0, 10);
    return this.prisma.user.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        // undefined = leave as is, null/"" = clear; the zodiac sign follows the birth date.
        ...(dto.birthDate !== undefined && {
          birthDate: birthDate ? new Date(`${birthDate}T00:00:00Z`) : null,
          zodiacSign: birthDate ? zodiacSign(birthDate) : null,
        }),
        ...(dto.birthTime !== undefined && { birthTime: dto.birthTime }),
        ...(dto.onboarded && { onboardedAt: new Date() }),
      },
    });
  }

  /** Deletes the account together with its readings and keys (cascade). */
  async remove(id: string, confirmEmail: string): Promise<void> {
    const user = await this.get(id);
    if (user.email !== confirmEmail.trim().toLowerCase()) {
      throw new BadRequestException(
        tr('Email не збігається. Введіть email свого акаунта', 'The email doesn’t match. Enter your account’s email'),
      );
    }
    await this.prisma.user.delete({ where: { id } });
  }
}
