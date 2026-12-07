import { randomBytes } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { SharedReadingDto } from '@tarot/shared';
import { tr } from '../../common/i18n';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { toSharedReadingDto } from './readings.mapper';

/** Public read-only links to readings (/s/<shareId>). Private by default; the owner can revoke a link. */
@Injectable()
export class ReadingSharingService {
  constructor(private readonly prisma: PrismaService) {}

  /** Makes a finished reading viewable at /s/<shareId>. Idempotent. */
  async share(userId: string, id: string): Promise<{ shareId: string }> {
    const r = await this.prisma.reading.findFirst({ where: { id, userId } });
    if (!r) throw new NotFoundException();
    if (r.status !== 'done') {
      throw new ConflictException(
        tr('Поділитися можна лише готовим гаданням', 'Only a finished reading can be shared'),
      );
    }
    if (r.shareId) return { shareId: r.shareId };
    // 9 random bytes = 12 URL-safe characters: unguessable, still short enough to share.
    const shareId = randomBytes(9).toString('base64url');
    await this.prisma.reading.update({ where: { id }, data: { shareId } });
    return { shareId };
  }

  /** Revokes the public link; the old URL stops working at once. */
  async unshare(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.reading.updateMany({ where: { id, userId }, data: { shareId: null } });
    if (!count) throw new NotFoundException();
  }

  /** Public view of a shared reading — no owner data. */
  async getShared(shareId: string): Promise<SharedReadingDto> {
    const r = await this.prisma.reading.findUnique({ where: { shareId }, include: { cards: true } });
    if (!r || r.status !== 'done' || !r.interpretation) {
      throw new NotFoundException(
        tr('Гадання не знайдено або доступ до нього закрито', 'The reading was not found or is no longer shared'),
      );
    }
    return toSharedReadingDto(r);
  }
}
