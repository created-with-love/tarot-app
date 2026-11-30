import { HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  parseInterpretation,
  SPREADS,
  type Interpretation,
  type ReadingDto,
  type ReadingListItem,
  type ReadingStreamEvent,
  type SpreadType,
} from '@tarot/shared';
import { AiBusyError, AiService } from '../ai/ai.service';
import type { Reading, ReadingCard } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { drawCards } from './draw';

const STALE_STREAM_MS = 2 * 60_000;

function toDto(r: Reading & { cards: ReadingCard[] }): ReadingDto {
  return {
    id: r.id,
    question: r.question,
    spreadType: r.spreadType,
    status: r.status === 'done' ? 'done' : r.status === 'failed' ? 'failed' : 'pending',
    summary: r.summary,
    interpretation: (r.interpretation as Interpretation | null) ?? null,
    cards: [...r.cards]
      .sort((a, b) => a.position - b.position)
      .map(({ cardId, position, reversed }) => ({ cardId, position, reversed })),
    createdAt: r.createdAt.toISOString(),
  };
}

@Injectable()
export class ReadingsService {
  private readonly log = new Logger(ReadingsService.name);
  private readonly dailyLimit: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    config: ConfigService,
  ) {
    this.dailyLimit = Number(config.get('DAILY_READING_LIMIT') ?? 10);
  }

  async create(userId: string, question: string, spreadType: SpreadType): Promise<ReadingDto> {
    const since = new Date(Date.now() - 24 * 3600_000);
    const used = await this.prisma.reading.count({ where: { userId, createdAt: { gte: since } } });
    if (used >= this.dailyLimit) {
      throw new HttpException(
        'Карти втомилися. Поверніться трохи згодом — ліміт гадань на добу вичерпано.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const cards = drawCards(SPREADS[spreadType].positions.length);
    const reading = await this.prisma.reading.create({
      data: { userId, question: question.trim(), spreadType, cards: { create: cards } },
      include: { cards: true },
    });
    return toDto(reading);
  }

  async list(userId: string, take = 50, cursor?: string): Promise<ReadingListItem[]> {
    const rows = await this.prisma.reading.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      select: { id: true, question: true, summary: true, spreadType: true, createdAt: true },
    });
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  }

  async get(userId: string, id: string): Promise<ReadingDto> {
    const r = await this.prisma.reading.findFirst({ where: { id, userId }, include: { cards: true } });
    if (!r) throw new NotFoundException();
    return toDto(r);
  }

  async remove(userId: string, id: string) {
    const { count } = await this.prisma.reading.deleteMany({ where: { id, userId } });
    if (!count) throw new NotFoundException();
  }

  /**
   * Generates the interpretation and reports progress via `emit`.
   * Generation runs to completion even if the client disconnects,
   * so the reading is always saved for the history.
   */
  async stream(userId: string, id: string, emit: (e: ReadingStreamEvent) => void) {
    const reading = await this.prisma.reading.findFirst({
      where: { id, userId },
      include: { cards: true, user: { select: { name: true, zodiacSign: true } } },
    });
    if (!reading) return emit({ type: 'error', message: 'Гадання не знайдено' });
    if (reading.status === 'done') return emit({ type: 'done', reading: toDto(reading) });

    // Claim the reading so two tabs don't generate it twice.
    const { count } = await this.prisma.reading.updateMany({
      where: {
        id,
        OR: [
          { status: { in: ['pending', 'failed'] } },
          { status: 'streaming', createdAt: { lt: new Date(Date.now() - STALE_STREAM_MS) } },
        ],
      },
      data: { status: 'streaming' },
    });
    if (!count) return this.waitForOther(userId, id, emit);

    let raw = '';
    try {
      const dto = toDto(reading);
      for await (const text of this.ai.interpret({
        question: reading.question,
        spreadType: reading.spreadType,
        cards: dto.cards,
        user: reading.user,
      })) {
        raw += text;
        emit({ type: 'delta', text });
      }
      const parsed = parseInterpretation(raw);
      if (!parsed.answer) {
        throw new Error(`Model response missing answer section; raw head: ${JSON.stringify(raw.slice(0, 300))}`);
      }

      const saved = await this.prisma.reading.update({
        where: { id },
        data: {
          status: 'done',
          summary: parsed.summary || reading.question.slice(0, 60),
          interpretation: { cards: parsed.cards, answer: parsed.answer },
        },
        include: { cards: true },
      });
      emit({ type: 'done', reading: toDto(saved) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.log.error(`Interpretation failed for ${id}: ${msg}`, err instanceof Error ? err.stack : undefined);
      await this.prisma.reading.update({ where: { id }, data: { status: 'failed' } });
      emit({
        type: 'error',
        message:
          err instanceof AiBusyError
            ? 'Карти зараз перевантажені — забагато питань до Всесвіту одночасно. Спробуйте за хвилину.'
            : 'Туман згустився — не вдалося отримати тлумачення. Спробуйте ще раз.',
      });
    }
  }

  /** Another request is generating this reading (e.g. the user reopened it): wait for the result. */
  private async waitForOther(userId: string, id: string, emit: (e: ReadingStreamEvent) => void) {
    const deadline = Date.now() + STALE_STREAM_MS;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1500));
      const r = await this.prisma.reading.findFirst({ where: { id, userId }, include: { cards: true } });
      if (!r) return emit({ type: 'error', message: 'Гадання не знайдено' });
      if (r.status === 'done') return emit({ type: 'done', reading: toDto(r) });
      if (r.status === 'failed') break;
    }
    emit({ type: 'error', message: 'Не вдалося отримати тлумачення. Спробуйте ще раз.' });
  }
}
