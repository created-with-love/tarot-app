import { randomBytes } from 'node:crypto';
import { HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  parseInterpretation,
  SPREADS,
  type Interpretation,
  type ReadingDto,
  type ReadingListItem,
  type ReadingStreamEvent,
  type SharedReadingDto,
  type SpreadType,
} from '@tarot/shared';
import { AiBusyError, AiKeyError, AiService, type ServedBy } from '../ai/ai.service';
import { KeysService } from '../keys/keys.module';
import { reportError } from '../common/monitoring';
import type { Reading, ReadingCard } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { drawCards } from './draw';

const STALE_STREAM_MS = 2 * 60_000;

const PROVIDER_NAMES = { GEMINI: 'Gemini', OPENAI: 'OpenAI', ANTHROPIC: 'Claude' } as const;

/** What the user sees when interpretation fails. */
function userMessage(err: unknown): string {
  if (err instanceof AiKeyError) {
    const name = PROVIDER_NAMES[err.provider];
    const said = err.detail ? ` Відповідь ${name}: «${err.detail}»` : '';
    if (err.kind === 'auth') return `Ваш ключ ${name} недійсний або відкликаний. Оновіть його в налаштуваннях.${said}`;
    if (err.kind === 'ratelimit')
      return `${name} тимчасово обмежив кількість запитів для вашого ключа. Спробуйте за хвилину або перемкніться на ключ Аркани в налаштуваннях.${said}`;
    if (err.kind === 'quota')
      return `${name} відхилив запит через квоту або оплату вашого ключа. Перевірте білінг саме того проєкту, до якого належить ключ, або перемкніться на ключ Аркани в налаштуваннях.${said}`;
    return `Обрана модель ${name} недоступна для вашого ключа. Виберіть іншу в налаштуваннях.${said}`;
  }
  if (err instanceof AiBusyError) return 'Карти зараз перевантажені — забагато питань до Всесвіту одночасно. Спробуйте за хвилину.';
  return 'Туман згустився — не вдалося отримати тлумачення. Спробуйте ще раз.';
}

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
    shareId: r.shareId,
  };
}

@Injectable()
export class ReadingsService {
  private readonly log = new Logger(ReadingsService.name);
  /** Readings per 24h on the shared (free) key. */
  private readonly guestLimit: number;
  /** Readings per 24h with the user's own key — a guard against abuse of our server. */
  private readonly ownKeyLimit: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly keys: KeysService,
    config: ConfigService,
  ) {
    this.guestLimit = Number(config.get('DAILY_READING_LIMIT') ?? 3);
    this.ownKeyLimit = Number(config.get('OWN_KEY_DAILY_LIMIT') ?? 100);
  }

  /** How many readings the user has left in the last 24 hours. */
  async usage(userId: string) {
    const own = await this.keys.ownKeyFor(userId);
    const since = new Date(Date.now() - 24 * 3600_000);
    const used = await this.prisma.reading.count({ where: { userId, ownKey: !!own, createdAt: { gte: since } } });
    return {
      used,
      limit: own ? this.ownKeyLimit : this.guestLimit,
      ownKey: own ? { provider: own.provider, model: own.model } : null,
    };
  }

  async create(userId: string, question: string, spreadType: SpreadType): Promise<ReadingDto> {
    const { used, limit, ownKey } = await this.usage(userId);
    if (used >= limit) {
      throw new HttpException(
        ownKey
          ? 'Ліміт гадань на добу вичерпано. Поверніться трохи згодом.'
          : `Безкоштовні гадання на сьогодні закінчились (${limit} на добу). Поверніться згодом або підключіть власний ключ AI в налаштуваннях — тоді ліміту майже немає.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const cards = drawCards(SPREADS[spreadType].positions.length);
    const reading = await this.prisma.reading.create({
      data: {
        userId,
        question: question.trim(),
        spreadType,
        ownKey: !!ownKey,
        provider: ownKey?.provider ?? null,
        cards: { create: cards },
      },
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

  /** Makes a finished reading viewable at /s/<shareId>. Idempotent. */
  async share(userId: string, id: string) {
    const r = await this.prisma.reading.findFirst({ where: { id, userId } });
    if (!r) throw new NotFoundException();
    if (r.status !== 'done') throw new HttpException('Поділитися можна лише готовим гаданням', HttpStatus.CONFLICT);
    if (r.shareId) return { shareId: r.shareId };
    const updated = await this.prisma.reading.update({
      where: { id },
      data: { shareId: randomBytes(9).toString('base64url') },
    });
    return { shareId: updated.shareId! };
  }

  /** Revokes the public link; the old URL stops working. */
  async unshare(userId: string, id: string) {
    const { count } = await this.prisma.reading.updateMany({ where: { id, userId }, data: { shareId: null } });
    if (!count) throw new NotFoundException();
  }

  /** Public view of a shared reading — no owner data. */
  async getShared(shareId: string): Promise<SharedReadingDto> {
    const r = await this.prisma.reading.findUnique({ where: { shareId }, include: { cards: true } });
    if (!r || r.status !== 'done' || !r.interpretation) throw new NotFoundException('Гадання не знайдено або доступ до нього закрито');
    const dto = toDto(r);
    return {
      question: dto.question,
      spreadType: dto.spreadType,
      summary: dto.summary,
      interpretation: dto.interpretation!,
      cards: dto.cards,
      createdAt: dto.createdAt,
    };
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
    const served: ServedBy = {};
    try {
      const dto = toDto(reading);
      const own = reading.ownKey ? await this.keys.ownKeyFor(userId) : null;
      for await (const text of this.ai.interpret(
        { question: reading.question, spreadType: reading.spreadType, cards: dto.cards, user: reading.user },
        own ?? undefined,
        served,
      )) {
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
          provider: served.provider ?? null,
          model: served.model ?? null,
          summary: parsed.summary || reading.question.slice(0, 60),
          interpretation: { cards: parsed.cards, answer: parsed.answer },
        },
        include: { cards: true },
      });
      emit({ type: 'done', reading: toDto(saved) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.log.error(`Interpretation failed for ${id}: ${msg}`, err instanceof Error ? err.stack : undefined);
      // Problems with a user's own key are expected and actionable by them — don't page on those.
      if (!(err instanceof AiKeyError)) {
        reportError(err, { area: 'interpretation', provider: served.provider ?? 'unknown', ownKey: String(reading.ownKey) });
      }
      await this.prisma.reading.update({ where: { id }, data: { status: 'failed' } });
      emit({ type: 'error', message: userMessage(err) });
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
