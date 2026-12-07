import type { Interpretation, ReadingDto, SharedReadingDto } from '@tarot/shared';
import type { Reading, ReadingCard } from '../../generated/prisma/client';

export type ReadingWithCards = Reading & { cards: ReadingCard[] };

/** The stored interpretation JSON ({ cards, answer }); null until the reading is done. */
export const interpretationOf = (r: Reading) => (r.interpretation as Interpretation | null) ?? null;

export function toReadingDto(r: ReadingWithCards, followUps?: ReadingWithCards[]): ReadingDto {
  return {
    id: r.id,
    question: r.question,
    spreadType: r.spreadType,
    // The web app only distinguishes "still coming" from done/failed.
    status: r.status === 'done' ? 'done' : r.status === 'failed' ? 'failed' : 'pending',
    summary: r.summary,
    interpretation: interpretationOf(r),
    cards: [...r.cards]
      .sort((a, b) => a.position - b.position)
      .map(({ cardId, position, reversed }) => ({ cardId, position, reversed })),
    createdAt: r.createdAt.toISOString(),
    shareId: r.shareId,
    lang: r.lang === 'en' ? 'en' : 'uk',
    parentId: r.parentId,
    ...(followUps && { followUps: followUps.map((f) => toReadingDto(f)) }),
  };
}

/** Public view of a shared reading: no ids, owner data or share state. Call only for a done reading. */
export function toSharedReadingDto(r: ReadingWithCards): SharedReadingDto {
  const dto = toReadingDto(r);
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
