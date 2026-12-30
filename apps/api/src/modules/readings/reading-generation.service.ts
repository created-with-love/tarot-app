import { Injectable, Logger } from '@nestjs/common';
import { parseInterpretation, type ReadingStreamEvent } from '@tarot/shared';
import { tr } from '../../common/i18n';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { reportError } from '../../infrastructure/monitoring/sentry';
import { AiKeyError, OwnKeyMissingError } from '../ai/ai.errors';
import { AiService } from '../ai/ai.service';
import type { ServedBy } from '../ai/ai.types';
import type { FollowUpContext } from '../ai/prompt';
import { toPromptUser } from '../ai/prompt-user';
import { KeysService } from '../keys/keys.service';
import { interpretationErrorMessage } from './interpretation-error-message';
import { interpretationOf, toReadingDto } from './readings.mapper';

/** How long a claim on a generation is honoured before another request may take it over. */
const STALE_CLAIM_MS = 2 * 60_000;
/** How often a second tab checks whether the first one finished the reading. */
const WAIT_POLL_MS = 1500;

export type EmitStreamEvent = (event: ReadingStreamEvent) => void;

/**
 * Generates a reading's interpretation with the AI and streams it to the client
 * (the SSE endpoint), then saves it. Generation runs to completion even if the client
 * disconnects, so the reading is always saved for the history.
 */
@Injectable()
export class ReadingGenerationService {
  private readonly log = new Logger(ReadingGenerationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly keys: KeysService,
  ) {}

  async stream(userId: string, id: string, emit: EmitStreamEvent): Promise<void> {
    const reading = await this.prisma.reading.findFirst({
      where: { id, userId },
      include: { cards: true, user: { select: { name: true, zodiacSign: true, birthDate: true, birthTime: true } } },
    });
    if (!reading) return emit({ type: 'error', message: tr('Гадання не знайдено', 'Reading not found') });
    if (reading.status === 'done') return emit({ type: 'done', reading: toReadingDto(reading) });

    if (!(await this.claim(id))) return this.waitForOther(userId, id, emit);

    let raw = '';
    const served: ServedBy = {};
    const dto = toReadingDto(reading);
    try {
      const own = reading.ownKey ? await this.keys.ownKeyFor(userId) : null;
      // Counted against the own-key bucket, so it must never be served by the shared key.
      if (reading.ownKey && !own) throw new OwnKeyMissingError();
      const context = reading.parentId ? await this.followUpContext(reading.parentId, reading.createdAt) : undefined;
      const chunks = this.ai.interpret(
        {
          question: reading.question,
          spreadType: reading.spreadType,
          cards: dto.cards,
          horizon: reading.horizon,
          at: reading.createdAt,
          user: toPromptUser(reading.user, reading.createdAt, reading.horizon),
          lang: dto.lang,
          context,
        },
        own ?? undefined, // null only for a shared-key reading (checked above)
        served,
        () => {
          raw = '';
          emit({ type: 'reset' });
        },
      );
      for await (const text of chunks) {
        raw += text;
        emit({ type: 'delta', text });
      }
      const parsed = parseInterpretation(raw);
      if (!parsed.answer) {
        // Head and tail: the head shows what the model started on, the tail where it stopped.
        throw new Error(
          `Model response missing answer section (${raw.length} chars); ` +
            `head: ${JSON.stringify(raw.slice(0, 300))}; tail: ${JSON.stringify(raw.slice(-300))}`,
        );
      }
      // Keep only blocks for cards that are actually on the table (a model may also
      // re-read the earlier spread of a follow-up as extra [2], [3]…).
      const cards = parsed.cards.filter((c) => c.position >= 0 && c.position < dto.cards.length);

      const saved = await this.prisma.reading.update({
        where: { id },
        data: {
          status: 'done',
          provider: served.provider ?? null,
          model: served.model ?? null,
          summary: parsed.summary || reading.question.slice(0, 60),
          interpretation: {
            cards,
            ...(parsed.together && { together: parsed.together }),
            answer: parsed.answer,
            ...(parsed.period && { period: parsed.period }),
            ...(parsed.step && { step: parsed.step }),
          },
        },
        include: { cards: true },
      });
      emit({ type: 'done', reading: toReadingDto(saved) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.log.error(`Interpretation failed for ${id}: ${msg}`, err instanceof Error ? err.stack : undefined);
      // Problems with a user's own key are expected and actionable by them — don't page on those.
      if (!(err instanceof AiKeyError) && !(err instanceof OwnKeyMissingError)) {
        reportError(err, {
          area: 'interpretation',
          provider: served.provider ?? 'unknown',
          ownKey: String(reading.ownKey),
        });
      }
      await this.prisma.reading.update({ where: { id }, data: { status: 'failed' } });
      emit({ type: 'error', message: interpretationErrorMessage(err, dto.lang) });
    }
  }

  /**
   * Claims the reading so two tabs don't generate it twice. A claim older than
   * STALE_CLAIM_MS is taken over (the process that held it most likely died).
   * Staleness is measured from the claim, not from createdAt: a failed reading retried
   * long after it was created must not be stolen by a second tab mid-generation.
   * @returns whether this request now owns the generation.
   */
  private async claim(id: string): Promise<boolean> {
    const staleBefore = new Date(Date.now() - STALE_CLAIM_MS);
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
    return count === 1;
  }

  /** Another request is generating this reading (e.g. the user reopened it): wait for the result. */
  private async waitForOther(userId: string, id: string, emit: EmitStreamEvent): Promise<void> {
    const deadline = Date.now() + STALE_CLAIM_MS;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, WAIT_POLL_MS));
      const r = await this.prisma.reading.findFirst({ where: { id, userId }, include: { cards: true } });
      if (!r) return emit({ type: 'error', message: tr('Гадання не знайдено', 'Reading not found') });
      if (r.status === 'done') return emit({ type: 'done', reading: toReadingDto(r) });
      if (r.status === 'failed') break;
    }
    emit({
      type: 'error',
      message: tr(
        'Не вдалося отримати тлумачення. Спробуйте ще раз.',
        'The interpretation didn’t come through. Please try again.',
      ),
    });
  }

  /** The earlier reading and the follow-ups asked before this one — context for the model. */
  private async followUpContext(rootId: string, before: Date): Promise<FollowUpContext | undefined> {
    const root = await this.prisma.reading.findUnique({
      where: { id: rootId },
      include: {
        cards: true,
        followUps: {
          where: { status: 'done', createdAt: { lt: before } },
          include: { cards: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    const answer = root && interpretationOf(root)?.answer;
    if (!root || !answer) return undefined;
    return {
      question: root.question,
      spreadType: root.spreadType,
      cards: toReadingDto(root).cards,
      answer,
      previous: root.followUps.map((f) => ({
        question: f.question,
        card: toReadingDto(f).cards[0],
        answer: interpretationOf(f)?.answer ?? '',
      })),
    };
  }
}
