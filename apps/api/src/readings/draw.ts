import { randomInt } from 'node:crypto';
import { DECK, type DrawnCard } from '@tarot/shared';

/**
 * Draws `count` distinct cards using a partial Fisher–Yates shuffle
 * with a cryptographically secure RNG. Each card has a 50% chance to be reversed.
 */
export function drawCards(
  count: number,
  rng: (max: number) => number = randomInt,
  /** Cards already on the table (e.g. the earlier spread of a follow-up question). */
  exclude: Iterable<string> = [],
): DrawnCard[] {
  const skip = new Set(exclude);
  const ids = DECK.map((c) => c.id).filter((id) => !skip.has(id));
  if (count < 1 || count > ids.length) throw new RangeError('invalid card count');
  for (let i = 0; i < count; i++) {
    const j = i + rng(ids.length - i);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, count).map((cardId, position) => ({
    cardId,
    position,
    reversed: rng(2) === 1,
  }));
}
