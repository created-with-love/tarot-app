import type { DrawnCard } from '@tarot/shared';
import { spreadPatterns } from './spread-patterns';

const spread = (...ids: string[]): DrawnCard[] =>
  ids.map((id, position) => ({ cardId: id.replace('!', ''), position, reversed: id.endsWith('!') }));

describe('spreadPatterns', () => {
  it('names the prevailing suit and links it to the element of the person’s sign', () => {
    const cards = spread('cups-01', 'cups-05', 'swords-03');
    expect(spreadPatterns(cards, {}, 'uk')).toContain('Переважає масть: Кубки (2) — почуття і стосунки');
    expect(spreadPatterns(cards, { zodiacSign: 'Риби' }, 'uk').join()).toContain('стихія знака людини');
  });

  it('names no prevailing suit on a tie', () => {
    expect(
      spreadPatterns(spread('cups-01', 'cups-05', 'swords-03', 'swords-04', 'major-01'), {}, 'uk').join(),
    ).not.toContain('масть:');
  });

  it('notices many Major Arcana, many reversals and a repeated rank', () => {
    expect(spreadPatterns(spread('major-01!', 'major-02!', 'cups-03'), {}, 'en')).toEqual([
      'Major Arcana: 2 of 3 — a turning point, not an everyday matter',
      'Reversed: 2 of 3 — the energy is held back or turned inward',
    ]);
    expect(spreadPatterns(spread('wands-03', 'major-02', 'cups-03'), {}, 'en')).toEqual([
      'Same rank repeats: Three of Wands, Three of Cups',
    ]);
  });

  it('points out the person’s own cards, even in a one-card reading', () => {
    expect(spreadPatterns(spread('major-08'), { birthCardId: 'major-08' }, 'en')).toEqual([
      "Strength is the person's own birth card",
    ]);
    expect(spreadPatterns(spread('major-08'), {}, 'en')).toEqual([]);
  });

  it('compares Obstacle and Advice in the five-card spread', () => {
    expect(
      spreadPatterns(spread('major-01', 'cups-02', 'major-03', 'wands-04', 'major-05'), {}, 'en').join(),
    ).toContain('opposing elements');
  });
});
