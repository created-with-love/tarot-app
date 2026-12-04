import { randomBytes } from 'node:crypto';
import { HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MAX_FOLLOW_UPS,
  parseInterpretation,
  SPREADS,
  type Lang,
  type Interpretation,
  type ReadingDto,
  type ReadingListItem,
  type ReadingStreamEvent,
  type SharedReadingDto,
  type SpreadType,
} from '@tarot/shared';
import { AiBusyError, AiKeyError, AiService, type ServedBy } from '../ai/ai.service';
import type { FollowUpContext } from '../ai/prompt';
import { KeysService } from '../keys/keys.module';
import { tr } from '../common/i18n';
import { reportError } from '../common/monitoring';
import type { Prisma, Reading, ReadingCard } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { drawCards } from './draw';

const STALE_STREAM_MS = 2 * 60_000;

type Tx = Prisma.TransactionClient;

const PROVIDER_NAMES = { GEMINI: 'Gemini', OPENAI: 'OpenAI', ANTHROPIC: 'Claude' } as const;

/** What the user sees when interpretation fails, in the reading's language. */
function userMessage(err: unknown, lang: Lang): string {
  const t = (uk: string, en: string) => tr(uk, en, lang);
  // Short and actionable. The provider's raw explanation goes to the server log only
  // (it is part of AiKeyError.message, which stream() logs).
  if (err instanceof AiKeyError) {
    const name = PROVIDER_NAMES[err.provider];
    if (err.kind === 'auth')
      return t(`Ваш ключ ${name} недійсний або відкликаний. Оновіть його в налаштуваннях.`, `Your ${name} key is invalid or revoked. Update it in settings.`);
    if (err.kind === 'ratelimit')
      return t(
        `${name} тимчасово обмежив запити для вашого ключа. Спробуйте за хвилину або перемкніться на ключ Аркани в налаштуваннях.`,
        `${name} is temporarily rate-limiting your key. Try again in a minute or switch to Arcana’s key in settings.`,
      );
    if (err.kind === 'quota' && err.provider === 'GEMINI' && /free_tier/i.test(err.detail))
      return t(
        'Ваш ключ Gemini працює на безкоштовному рівні: його проєкт не має підключеного білінгу. Підключіть білінг до цього проєкту в Google AI Studio або створіть ключ у платному проєкті.',
        'Your Gemini key is on the free tier: its project has no billing set up. Enable billing for that project in Google AI Studio, or create a key in a paid project.',
      );
    if (err.kind === 'quota')
      return t(
        `${name} відхилив запит через квоту або оплату ключа. Перевірте баланс і білінг у кабінеті ${name} або перемкніться на ключ Аркани в налаштуваннях.`,
        `${name} refused the request because of the key’s quota or billing. Check the balance and billing in your ${name} account, or switch to Arcana’s key in settings.`,
      );
    return t(`Обрана модель ${name} недоступна для вашого ключа. Виберіть іншу в налаштуваннях.`, `The chosen ${name} model isn’t available for your key. Pick another one in settings.`);
  }
  if (err instanceof AiBusyError)
    return t(
      'Карти зараз перевантажені — забагато питань до Всесвіту одночасно. Спробуйте за хвилину.',
      'The cards are overwhelmed — too many questions to the universe at once. Try again in a minute.',
    );
  return t('Туман згустився — не вдалося отримати тлумачення. Спробуйте ще раз.', 'The mist thickened — the interpretation didn’t come through. Please try again.');
}

type ReadingWithCards = Reading & { cards: ReadingCard[] };

function toDto(r: ReadingWithCards, followUps?: ReadingWithCards[]): ReadingDto {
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
    lang: r.lang === 'en' ? 'en' : 'uk',
    parentId: r.parentId,
    ...(followUps && { followUps: followUps.map((f) => toDto(f)) }),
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
  async usage(userId: string, tx: Tx = this.prisma) {
    const own = await this.keys.ownKeyFor(userId);
    const since = new Date(Date.now() - 24 * 3600_000);
    const used = await tx.reading.count({ where: { userId, ownKey: !!own, createdAt: { gte: since } } });
    return {
      used,
      limit: own ? this.ownKeyLimit : this.guestLimit,
      ownKey: own ? { provider: own.provider, model: own.model } : null,
    };
  }

  /**
   * Runs `fn` while holding a per-user transaction-scoped advisory lock, so the
   * "check the limit, then insert" sequence is atomic: parallel requests of one user
   * queue up instead of all passing the check and exceeding the daily limit.
   */
  private withUserLock<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
      return fn(tx);
    });
  }

  /** Throws 429 when the daily limit is reached; returns the active own key, if any. Call inside withUserLock. */
  private async checkLimit(userId: string, tx: Tx) {
    const { used, limit, ownKey } = await this.usage(userId, tx);
    if (used >= limit) {
      throw new HttpException(
        ownKey
          ? tr('Ліміт гадань на добу вичерпано. Поверніться трохи згодом.', 'You’ve reached the daily reading limit. Come back a bit later.')
          : tr(
              `Безкоштовні гадання на сьогодні закінчились (${limit} на добу). Поверніться згодом або підключіть власний ключ AI в налаштуваннях — тоді ліміту майже немає.`,
              `You’ve used today’s free readings (${limit} a day). Come back later, or connect your own AI key in settings — then there’s almost no limit.`,
            ),
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return ownKey;
  }

  async create(userId: string, question: string, spreadType: SpreadType, lang: Lang): Promise<ReadingDto> {
    const reading = await this.withUserLock(userId, async (tx) => {
      const ownKey = await this.checkLimit(userId, tx);
      return tx.reading.create({
        data: {
          userId,
          question: question.trim(),
          spreadType,
          lang,
          ownKey: !!ownKey,
          provider: ownKey?.provider ?? null,
          cards: { create: drawCards(SPREADS[spreadType].positions.length) },
        },
        include: { cards: true },
      });
    });
    return toDto(reading);
  }

  /**
   * A follow-up question to a finished reading: one extra card, never one already on the table,
   * interpreted with the earlier spread and answers as context. Counts toward the daily limit.
   */
  async followUp(userId: string, id: string, question: string): Promise<ReadingDto> {
    const target = await this.prisma.reading.findFirst({ where: { id, userId }, select: { id: true, parentId: true } });
    if (!target) throw new NotFoundException();
    // Under the user lock: the follow-up count, the "previous one finished" rule and the
    // daily limit are checked and the new reading inserted atomically.
    const reading = await this.withUserLock(userId, (tx) => this.createFollowUp(tx, userId, target.parentId ?? target.id, question));
    return toDto(reading);
  }

  private async createFollowUp(tx: Tx, userId: string, rootId: string, question: string) {
    // Follow-ups always hang off the root reading, so the thread stays flat.
    const root = await tx.reading.findUniqueOrThrow({
      where: { id: rootId },
      include: { cards: true, followUps: { include: { cards: true } } },
    });
    if (root.status !== 'done') {
      throw new HttpException(tr('Спершу дочекайтеся відповіді карт', 'Wait for the cards to answer first'), HttpStatus.CONFLICT);
    }
    if (root.followUps.length >= MAX_FOLLOW_UPS) {
      throw new HttpException(
        tr(
          `До одного гадання можна поставити до ${MAX_FOLLOW_UPS} уточнень. Поставте нове питання.`,
          `A reading takes up to ${MAX_FOLLOW_UPS} follow-up questions. Ask a new question instead.`,
        ),
        HttpStatus.CONFLICT,
      );
    }
    if (root.followUps.some((f) => f.status !== 'done' && f.status !== 'failed')) {
      throw new HttpException(tr('Карти ще відповідають на попереднє уточнення', 'The cards are still answering the previous follow-up'), HttpStatus.CONFLICT);
    }
    const ownKey = await this.checkLimit(userId, tx);
    const onTable = [...root.cards, ...root.followUps.flatMap((f) => f.cards)].map((c) => c.cardId);
    return tx.reading.create({
      data: {
        userId,
        parentId: root.id,
        question: question.trim(),
        spreadType: 'CLARIFY',
        lang: root.lang,
        ownKey: !!ownKey,
        provider: ownKey?.provider ?? null,
        cards: { create: drawCards(1, undefined, onTable) },
      },
      include: { cards: true },
    });
  }

  async list(userId: string, take = 50, cursor?: string): Promise<ReadingListItem[]> {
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
    return toDto(r, r.parentId ? undefined : r.followUps);
  }

  /** Makes a finished reading viewable at /s/<shareId>. Idempotent. */
  async share(userId: string, id: string) {
    const r = await this.prisma.reading.findFirst({ where: { id, userId } });
    if (!r) throw new NotFoundException();
    if (r.status !== 'done') {
      throw new HttpException(tr('Поділитися можна лише готовим гаданням', 'Only a finished reading can be shared'), HttpStatus.CONFLICT);
    }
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
    if (!r || r.status !== 'done' || !r.interpretation) {
      throw new NotFoundException(tr('Гадання не знайдено або доступ до нього закрито', 'The reading was not found or is no longer shared'));
    }
    const dto = toDto(r);
    return {
      lang: dto.lang,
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
    if (!reading) return emit({ type: 'error', message: tr('Гадання не знайдено', 'Reading not found') });
    if (reading.status === 'done') return emit({ type: 'done', reading: toDto(reading) });

    // Claim the reading so two tabs don't generate it twice. A claim older than
    // STALE_STREAM_MS is taken over (the process that held it most likely died).
    // Staleness is measured from the claim, not from createdAt: a failed reading retried
    // long after it was created must not be stolen by a second tab mid-generation.
    const staleBefore = new Date(Date.now() - STALE_STREAM_MS);
    const { count } = await this.prisma.reading.updateMany({
      where: {
        id,
        OR: [
          { status: { in: ['pending', 'failed'] } },
          { status: 'streaming', claimedAt: { lt: staleBefore } },
          // Claimed before the claimedAt column existed.
          { status: 'streaming', claimedAt: null, createdAt: { lt: staleBefore } },
        ],
      },
      data: { status: 'streaming', claimedAt: new Date() },
    });
    if (!count) return this.waitForOther(userId, id, emit);

    let raw = '';
    const served: ServedBy = {};
    const dto = toDto(reading);
    try {
      const own = reading.ownKey ? await this.keys.ownKeyFor(userId) : null;
      const context = reading.parentId ? await this.followUpContext(reading.parentId, reading.createdAt) : undefined;
      for await (const text of this.ai.interpret(
        {
          question: reading.question,
          spreadType: reading.spreadType,
          cards: dto.cards,
          user: reading.user,
          lang: dto.lang,
          context,
        },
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
      emit({ type: 'error', message: userMessage(err, dto.lang) });
    }
  }

  /** Another request is generating this reading (e.g. the user reopened it): wait for the result. */
  private async waitForOther(userId: string, id: string, emit: (e: ReadingStreamEvent) => void) {
    const deadline = Date.now() + STALE_STREAM_MS;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1500));
      const r = await this.prisma.reading.findFirst({ where: { id, userId }, include: { cards: true } });
      if (!r) return emit({ type: 'error', message: tr('Гадання не знайдено', 'Reading not found') });
      if (r.status === 'done') return emit({ type: 'done', reading: toDto(r) });
      if (r.status === 'failed') break;
    }
    emit({ type: 'error', message: tr('Не вдалося отримати тлумачення. Спробуйте ще раз.', 'The interpretation didn’t come through. Please try again.') });
  }

  /** The earlier reading and the follow-ups asked before this one — context for the model. */
  private async followUpContext(rootId: string, before: Date): Promise<FollowUpContext | undefined> {
    const root = await this.prisma.reading.findUnique({
      where: { id: rootId },
      include: {
        cards: true,
        followUps: { where: { status: 'done', createdAt: { lt: before } }, include: { cards: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    const answer = (root?.interpretation as Interpretation | null)?.answer;
    if (!root || !answer) return undefined;
    return {
      question: root.question,
      spreadType: root.spreadType,
      cards: toDto(root).cards,
      answer,
      previous: root.followUps.map((f) => ({
        question: f.question,
        card: toDto(f).cards[0],
        answer: (f.interpretation as Interpretation | null)?.answer ?? '',
      })),
    };
  }
}
