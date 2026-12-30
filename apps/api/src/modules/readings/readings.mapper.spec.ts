import { toReadingDto, toSharedReadingDto, type ReadingWithCards } from './readings.mapper';

const row = {
  id: 'r1',
  question: 'Питання?',
  spreadType: 'ONE',
  horizon: 'YEAR',
  status: 'done',
  lang: 'uk',
  createdAt: new Date('2026-12-30T10:00:00Z'),
  cards: [],
  interpretation: { cards: [], answer: 'Так.', period: 'Ви Телець, 4-й дім.', step: 'Дія.' },
} as unknown as ReadingWithCards;

describe('toSharedReadingDto', () => {
  it('leaves out the period, which tells about the owner’s birth date', () => {
    expect(toReadingDto(row).interpretation?.period).toBe('Ви Телець, 4-й дім.');
    expect(toSharedReadingDto(row).interpretation).toEqual({ cards: [], answer: 'Так.', step: 'Дія.' });
  });
});
