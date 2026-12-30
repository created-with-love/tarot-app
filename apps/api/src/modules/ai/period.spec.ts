import { personPeriod, readingWindow } from './period';
import { horizonLine, periodLines } from './period-lines';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (d: string) => new Date(`${d}T10:00:00Z`);

describe('readingWindow', () => {
  it('counts calendar months and never spills over a short month', () => {
    expect(iso(readingWindow(utc('2026-12-30'), 'QUARTER').to)).toBe('2027-03-30');
    expect(iso(readingWindow(utc('2027-01-31'), 'NOW').to)).toBe('2027-02-28');
    expect(iso(readingWindow(utc('2026-12-30'), 'YEAR').to)).toBe('2027-12-30');
  });
});

describe('personPeriod', () => {
  it('counts houses from the person’s own sign', () => {
    // 30 December 2026: the Sun in Capricorn, Jupiter in Leo, Saturn in Aries.
    const taurus = personPeriod('Телець', new Date('1990-05-10'), utc('2026-12-30'), 'NOW')!;
    expect(taurus.sun.slice(0, 2).map((s) => s.house)).toEqual([9, 10]);
    expect(taurus.sun[0].from).toBeNull();
    expect(taurus.sun[1].from).toEqual(taurus.sun[0].until);
    expect(taurus.sun[0].until.toISOString()).toMatch(/^2027-01-2[01]/);
    expect(taurus.jupiter.map((s) => s.house)).toEqual([4]);
    expect(taurus.saturn.map((s) => s.house)).toEqual([12]);
  });

  it('follows a planet that turns back into the previous sign', () => {
    // Known dates: Saturn entered Aries on 25 May 2025 and went back to Pisces on 1 September 2025.
    const aries = personPeriod('Овен', new Date('1990-04-01'), utc('2025-05-01'), 'YEAR')!;
    expect(aries.saturn.slice(0, 3).map((s) => [s.house, iso(s.until)])).toEqual([
      [12, '2025-05-25'],
      [1, '2025-09-01'],
      [12, '2026-02-14'],
    ]);
  });

  it('moves the theme of the year on the birthday', () => {
    const house = (at: string) => personPeriod('Телець', new Date('1990-05-10'), utc(at), 'NOW')!.yearHouse;
    expect(house('2027-05-09')).toBe(1); // 36 years
    expect(house('2027-05-10')).toBe(2); // 37 years
  });

  it('gives the Sun’s dates for every house once, however short the time asked about', () => {
    const { sun } = personPeriod('Лев', new Date('1993-08-02'), utc('2026-12-30'), 'NOW')!;
    expect(sun.map((s) => s.house).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('needs a birth date', () => {
    expect(personPeriod(null, null, utc('2026-12-30'), 'NOW')).toBeNull();
  });
});

describe('period in the prompt', () => {
  it('puts everything about a house on its line, with the start of a stay that is still ahead', () => {
    const period = personPeriod('Телець', new Date('1990-05-10'), utc('2026-12-30'), 'QUARTER')!;
    const uk = periodLines(period, 'uk');
    expect(uk).toHaveLength(13);
    expect(uk[4]).toMatch(
      /^- 4-й дім \(оселя, батьки, родина\)\. Сонце, увага й сили: з 23 липня 2027 до 23 серпня 2027/,
    );
    expect(uk[4]).toContain('Юпітер, зростання дається легше: зараз і до 26 липня 2027');
    expect(periodLines(period, 'en')[4]).toContain('Jupiter, growth comes easier: now and until 26 July 2027');
    expect(uk.join()).not.toMatch(/1990|10 травня/);
  });

  it('tells the model today’s date and the chosen stretch of time', () => {
    expect(horizonLine(utc('2026-12-30'), 'QUARTER', 'uk')).toContain(
      'найближчі 3 місяці (30 грудня 2026 – 30 березня 2027)',
    );
  });
});
