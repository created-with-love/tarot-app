import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  MAX_FOLLOW_UPS,
  SPREADS,
  type Horizon,
  type Lang,
  type ReadingDto,
  type ReadingListItem,
  type SpreadType,
} from '@tarot/shared';
import { tr } from '../../common/i18n';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { Tx } from '../../infrastructure/database/transaction';
import { drawCards } from './draw-cards';
import { ReadingLimitsService } from './reading-limits.service';
import { toReadingDto, type ReadingWithCards } from './readings.mapper';

interface NewReading {
  question: string;
  spreadType: SpreadType;
  horizon: Horizon;
  lang: Lang;
}

/**
 * Creating, listing and deleting readings. A new reading only has its cards drawn;
 * the interpretation is generated when the client opens its stream (ReadingGenerationService).
 */
@Injectable()
export class ReadingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limits: ReadingLimitsService,
  ) {}

  async create(userId: string, { question, spreadType, horizon, lang }: NewReading): Promise<ReadingDto> {
    const reading = await this.limits.withUserLock(userId, async (tx) => {
      const ownKey = await this.limits.assertWithinLimit(userId, tx);
      return tx.reading.create({
        data: {
          userId,
          question: question.trim(),
          spreadType,
          horizon,
          lang,
          ownKey: !!ownKey,
          provider: ownKey?.provider ?? null,
          cards: { create: drawCards(SPREADS[spreadType].positions.length) },
        },
        include: { cards: true },
      });
    });
    return toReadingDto(reading);
  }

  /**
   * A follow-up question to a finished reading: one extra card, never one already on the table,
   * interpreted with the earlier spread and answers as context. Counts toward the daily limit.
   */
  async followUp(userId: string, id: string, question: string): Promise<ReadingDto> {
    const target = await this.prisma.reading.findFirst({ where: { id, userId }, select: { id: true, parentId: true } });
    if (!target) throw new NotFoundException();
    // Follow-ups always hang off the root reading, so the thread stays flat.
    const rootId = target.parentId ?? target.id;
    // Under the user lock: the follow-up count, the "previous one finished" rule and the
    // daily limit are checked and the new reading inserted atomically.
    const reading = await this.limits.withUserLock(userId, (tx) => this.createFollowUp(tx, userId, rootId, question));
    return toReadingDto(reading);
  }

  async list(userId: string, take: number, cursor?: string): Promise<ReadingListItem[]> {
    const rows = await this.prisma.reading.findMany({
      where: { userId, parentId: null }, // follow-ups live inside their reading
      orderBy: { createdAt: 'desc' },
      take,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      select: { id: true, question: true, summary: true, spreadType: true, createdAt: true },
    });
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  }

  async get(userId: string, id: string): Promise<ReadingDto> {
    const r = await this.prisma.reading.findFirst({
      where: { id, userId },
      include: { cards: true, followUps: { include: { cards: true }, orderBy: { createdAt: 'asc' } } },
    });
    if (!r) throw new NotFoundException();
    return toReadingDto(r, r.parentId ? undefined : r.followUps);
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.reading.deleteMany({ where: { id, userId } });
    if (!count) throw new NotFoundException();
  }

  private async createFollowUp(tx: Tx, userId: string, rootId: string, question: string): Promise<ReadingWithCards> {
    const root = await tx.reading.findUniqueOrThrow({
      where: { id: rootId },
      include: { cards: true, followUps: { include: { cards: true } } },
    });
    if (root.status !== 'done') {
      throw new ConflictException(tr('Спершу дочекайтеся відповіді карт', 'Wait for the cards to answer first'));
    }
    if (root.followUps.length >= MAX_FOLLOW_UPS) {
      throw new ConflictException(
        tr(
          `До одного гадання можна поставити до ${MAX_FOLLOW_UPS} уточнень. Поставте нове питання.`,
          `A reading takes up to ${MAX_FOLLOW_UPS} follow-up questions. Ask a new question instead.`,
        ),
      );
    }
    if (root.followUps.some((f) => f.status !== 'done' && f.status !== 'failed')) {
      throw new ConflictException(
        tr('Карти ще відповідають на попереднє уточнення', 'The cards are still answering the previous follow-up'),
      );
    }
    const ownKey = await this.limits.assertWithinLimit(userId, tx);
    const onTable = [...root.cards, ...root.followUps.flatMap((f) => f.cards)].map((c) => c.cardId);
    return tx.reading.create({
      data: {
        userId,
        parentId: root.id,
        question: question.trim(),
        spreadType: 'CLARIFY',
        horizon: root.horizon,
        lang: root.lang,
        ownKey: !!ownKey,
        provider: ownKey?.provider ?? null,
        cards: { create: drawCards(1, undefined, onTable) },
      },
      include: { cards: true },
    });
  }
}
