import { DECK, parseInterpretation, SPREADS } from '@tarot/shared';
import { drawCards } from './draw-cards';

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

  it.each([
    ['markdown-wrapped tags', '**[1]**\nперша\n\n**[ВІДПОВІДЬ]**\nвідповідь\n**[ПІДСУМОК]**\n**Назва**'],
    ['heading tags', '### [1]\nперша\n### [ВІДПОВІДЬ]\nвідповідь\n### [ПІДСУМОК]\nНазва'],
    ['text on the tag line', '[1] перша\n[ВІДПОВІДЬ] відповідь\n[ПІДСУМОК] Назва'],
    ['colon headings', '[1]\nперша\nВІДПОВІДЬ:\nвідповідь\nПІДСУМОК: Назва'],
  ])('tolerates %s', (_, raw) => {
    const p = parseInterpretation(raw);
    expect(p.cards).toEqual([{ position: 0, short: 'перша' }]);
    expect(p.answer).toBe('відповідь');
    expect(p.summary).toBe('Назва');
  });

  it('does not treat prose starting with "Відповідь" as a tag', () => {
    const p = parseInterpretation('[1]\nВідповідь карт тут — речення\n[ВІДПОВІДЬ]\nок');
    expect(p.cards[0].short).toBe('Відповідь карт тут — речення');
    expect(p.answer).toBe('ок');
  });

  it('keeps untagged text as the answer', () => {
    expect(parseInterpretation('Просто текст.').answer).toBe('Просто текст.');
  });

  it('strips inline bold markdown', () => {
    expect(parseInterpretation('[ВІДПОВІДЬ]\nКарта **Сила** радить').answer).toBe('Карта Сила радить');
  });

  it('handles partial (streaming) input', () => {
    const p = parseInterpretation('[1]\nпер');
    expect(p.cards).toEqual([{ position: 0, short: 'пер' }]);
    expect(p.answer).toBe('');
  });
});

describe('parseInterpretation: how the cards connect, and the step', () => {
  it.each([
    ['plain', '[1]\nперша\n[РАЗОМ]\nзв’язок\n[ВІДПОВІДЬ]\nтак\n[КРОК]\nзателефонуйте\n[ПІДСУМОК]\nНазва'],
    [
      'markdown-wrapped',
      '**[1]** перша\n**[РАЗОМ]**\nзв’язок\n### [ВІДПОВІДЬ]\nтак\n**[КРОК]** зателефонуйте\n[ПІДСУМОК] Назва',
    ],
    ['English', '[1]\nперша\n[TOGETHER]\nзв’язок\n[ANSWER]\nтак\n[STEP]\nзателефонуйте\n[SUMMARY]\nНазва'],
  ])('parses %s tags', (_, raw) => {
    expect(parseInterpretation(raw)).toEqual({
      cards: [{ position: 0, short: 'перша' }],
      together: 'зв’язок',
      answer: 'так',
      step: 'зателефонуйте',
      summary: 'Назва',
    });
  });

  it.each(['[ПЕРІОД]\n', '**[PERIOD]** '])('reads the period between the answer and the step (%s)', (tag) => {
    const p = parseInterpretation(`[ВІДПОВІДЬ]\nтак\n${tag}Юпітер у 4-му домі\n[КРОК]\nдія`);
    expect(p).toMatchObject({ answer: 'так', period: 'Юпітер у 4-му домі', step: 'дія' });
  });

  it('keeps prose starting with "Крок:" in the answer', () => {
    const p = parseInterpretation('[ВІДПОВІДЬ]\nТак.\nКрок: сміливий, але ваш.');
    expect(p.answer).toBe('Так.\nКрок: сміливий, але ваш.');
    expect(p.step).toBeUndefined();
  });
});

describe('drawCards with excluded cards', () => {
  it('never draws a card that is already on the table', () => {
    const taken = DECK.slice(0, 77).map((c) => c.id);
    for (let i = 0; i < 20; i++) expect(drawCards(1, undefined, taken)[0].cardId).toBe(DECK[77].id);
  });
});

describe('parseInterpretation in English', () => {
  it('accepts [ANSWER] and [SUMMARY]', () => {
    const p = parseInterpretation('[1]\nThe Sun shines.\n[ANSWER]\nYes.\n[SUMMARY]\nA bright path');
    expect(p).toEqual({ cards: [{ position: 0, short: 'The Sun shines.' }], answer: 'Yes.', summary: 'A bright path' });
  });
});
