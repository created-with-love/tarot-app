import { birthCardId, bornBy, yearCardId } from '@tarot/shared';
import { toPromptUser } from './prompt-user';

describe('birth cards', () => {
  it('adds day, month and year, then the digits of the sum', () => {
    expect(birthCardId('1993-08-02')).toBe('major-05'); // 2003 → 5
    expect(birthCardId('1990-05-24')).toBe('major-12'); // 2019 → 12
    expect(birthCardId('1991-01-01')).toBe('major-00'); // 1993 → 22, The Fool
    expect(birthCardId('02.08.1993')).toBeNull();
  });

  it('counts the card of the year from the birthday and that year', () => {
    expect(yearCardId('1993-08-02', 2026)).toBe('major-11'); // 2036 → 11
  });

  it('tells a day birth from a night birth', () => {
    expect([bornBy('05:55'), bornBy('06:00'), bornBy('17:55'), bornBy('18:00')]).toEqual([
      'night',
      'day',
      'day',
      'night',
    ]);
  });
});

describe('toPromptUser', () => {
  const profile = { name: 'Олена', zodiacSign: 'Лев', birthDate: new Date('1993-08-02T00:00:00Z'), birthTime: '23:40' };

  it('has no period without a birth date', () => {
    const user = toPromptUser({ ...profile, zodiacSign: null, birthDate: null }, new Date(), 'YEAR');
    expect(user.period).toBeNull();
  });

  it('turns the birth date and time into cards, never passing them on', () => {
    const user = toPromptUser(profile, new Date('2026-12-29T12:00:00Z'), 'NOW');
    expect(user).toEqual({
      name: 'Олена',
      zodiacSign: 'Лев',
      birthCardId: 'major-05',
      yearCardId: 'major-11',
      born: 'night',
      period: expect.objectContaining({ yearHouse: 10 }), // 33 years
    });
    expect(JSON.stringify(user)).not.toMatch(/1993|23:40/);
  });
});
