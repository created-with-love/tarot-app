import { DECK, parseInterpretation, SPREADS } from '@tarot/shared';
import { drawCards } from './draw';

describe('drawCards', () => {
  it.each(Object.values(SPREADS))('draws the right number of unique cards for $type', (spread) => {
    const cards = drawCards(spread.positions.length);
    expect(cards).toHaveLength(spread.positions.length);
    expect(new Set(cards.map((c) => c.cardId)).size).toBe(cards.length);
    expect(cards.map((c) => c.position)).toEqual(cards.map((_, i) => i));
  });

  it('can draw the full deck without duplicates', () => {
    const cards = drawCards(DECK.length);
    expect(new Set(cards.map((c) => c.cardId)).size).toBe(78);
  });

  it('produces both orientations and roughly uniform first cards', () => {
    const counts = new Map<string, number>();
    let reversed = 0;
    const N = 20_000;
    for (let i = 0; i < N; i++) {
      const [c] = drawCards(1);
      counts.set(c.cardId, (counts.get(c.cardId) ?? 0) + 1);
      if (c.reversed) reversed++;
    }
    expect(counts.size).toBe(78);
    expect(reversed / N).toBeGreaterThan(0.45);
    expect(reversed / N).toBeLessThan(0.55);
  });

  it('rejects invalid counts', () => {
    expect(() => drawCards(0)).toThrow(RangeError);
    expect(() => drawCards(79)).toThrow(RangeError);
  });
});

describe('parseInterpretation', () => {
  it('parses tagged model output', () => {
    const p = parseInterpretation('[1]\nперша\n[2]\nдруга\nрядок\n[ВІДПОВІДЬ]\nвідповідь\n[ПІДСУМОК]\n«Нова робота»');
    expect(p.cards).toEqual([
      { position: 0, short: 'перша' },
      { position: 1, short: 'друга\nрядок' },
    ]);
    expect(p.answer).toBe('відповідь');
    expect(p.summary).toBe('Нова робота');
  });

  it('handles partial (streaming) input', () => {
    const p = parseInterpretation('[1]\nпер');
    expect(p.cards).toEqual([{ position: 0, short: 'пер' }]);
    expect(p.answer).toBe('');
  });
});
