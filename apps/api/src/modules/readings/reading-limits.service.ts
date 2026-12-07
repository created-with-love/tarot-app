import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Usage } from '@tarot/shared';
import { tr } from '../../common/i18n';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { Tx } from '../../infrastructure/database/transaction';
import type { OwnKey } from '../ai/ai.types';
import { KeysService } from '../keys/keys.service';

const WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Daily reading limits. Readings on the app's shared (free) key and on the user's own
 * key are counted separately, with different limits.
 */
@Injectable()
export class ReadingLimitsService {
  /** Readings per 24h on the shared (free) key. */
  private readonly sharedKeyLimit: number;
  /** Readings per 24h with the user's own key — a guard against abuse of our server. */
  private readonly ownKeyLimit: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly keys: KeysService,
    config: ConfigService,
  ) {
    this.sharedKeyLimit = config.getOrThrow<number>('DAILY_READING_LIMIT');
    this.ownKeyLimit = config.getOrThrow<number>('OWN_KEY_DAILY_LIMIT');
  }

  /** How many readings the user has made in the last 24 hours, against which limit. */
  async usage(userId: string, tx: Tx = this.prisma): Promise<Usage> {
    const own = await this.keys.ownKeyFor(userId);
    const since = new Date(Date.now() - WINDOW_MS);
    const used = await tx.reading.count({ where: { userId, ownKey: !!own, createdAt: { gte: since } } });
    return {
      used,
      limit: own ? this.ownKeyLimit : this.sharedKeyLimit,
      ownKey: own ? { provider: own.provider, model: own.model } : null,
    };
  }

  /**
   * Runs `fn` in a transaction holding a per-user advisory lock, so "check the limit,
   * then insert" is atomic: parallel requests of one user queue up instead of all
   * passing the check and exceeding the daily limit.
   */
  withUserLock<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
      return fn(tx);
    });
  }

  /**
   * Call inside withUserLock.
   * @returns the active own key's provider and model, or null for the shared key.
   * @throws 429 when the daily limit is reached.
   */
  async assertWithinLimit(userId: string, tx: Tx): Promise<Pick<OwnKey, 'provider' | 'model'> | null> {
    const { used, limit, ownKey } = await this.usage(userId, tx);
    if (used < limit) return ownKey;
    throw new HttpException(
      ownKey
        ? tr(
            'Ліміт гадань на добу вичерпано. Поверніться трохи згодом.',
            'You’ve reached the daily reading limit. Come back a bit later.',
          )
        : tr(
            `Безкоштовні гадання на сьогодні закінчились (${limit} на добу). Поверніться згодом або підключіть власний ключ AI в налаштуваннях — тоді ліміту майже немає.`,
            `You’ve used today’s free readings (${limit} a day). Come back later, or connect your own AI key in settings — then there’s almost no limit.`,
          ),
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
