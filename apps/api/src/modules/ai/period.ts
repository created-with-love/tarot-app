import { Body, Ecliptic, GeoVector } from 'astronomy-engine';
import { HORIZON_MONTHS, type Horizon } from '@tarot/shared';

/** Signs in zodiac order, named the way they are stored on the user. */
const SIGNS = [
  'Овен',
  'Телець',
  'Близнюки',
  'Рак',
  'Лев',
  'Діва',
  'Терези',
  'Скорпіон',
  'Стрілець',
  'Козеріг',
  'Водолій',
  'Риби',
];
const DAY_MS = 86_400_000;
/** Saturn, the slowest planet used, stays in a sign for about two and a half years. */
const MAX_DAYS = 1200;

/** A planet's stay in one house. `from` is null when it was there before the reading; `until` is the day it moves on. */
export interface Stay {
  house: number;
  from: Date | null;
  until: Date;
}

/**
 * The person's current astrological period in solar houses: the sign of the Sun counts as the
 * first house. Real houses need the exact time and the place of birth, which we don't ask for.
 */
export interface Period {
  /** The house whose turn it is this year of life (annual profection, one house per year from birth). */
  yearHouse: number;
  /** One stay per house: the Sun goes round all twelve in a year, whatever time the reading is about. */
  sun: Stay[];
  jupiter: Stay[];
  saturn: Stay[];
}

/** The time window of a reading. */
export function readingWindow(at: Date, horizon: Horizon): { from: Date; to: Date } {
  const month = at.getUTCMonth() + HORIZON_MONTHS[horizon];
  // The last day of the target month when it is shorter: 31 January + 1 month is 28 February, not 3 March.
  const lastDay = new Date(Date.UTC(at.getUTCFullYear(), month + 1, 0)).getUTCDate();
  return { from: at, to: new Date(Date.UTC(at.getUTCFullYear(), month, Math.min(at.getUTCDate(), lastDay))) };
}

/** Full years on the given day. */
function ageOn(birth: Date, at: Date): number {
  const hadBirthday =
    at.getUTCMonth() > birth.getUTCMonth() ||
    (at.getUTCMonth() === birth.getUTCMonth() && at.getUTCDate() >= birth.getUTCDate());
  return at.getUTCFullYear() - birth.getUTCFullYear() - (hadBirthday ? 0 : 1);
}

const signAt = (body: Body, day: Date) => Math.floor(Ecliptic(GeoVector(body, day, true)).elon / 30) % 12;

/** Every house the planet passes in the window. The last stay runs to its real end, even past the window. */
function stays(body: Body, sunSign: number, from: Date, to: Date): Stay[] {
  const result: Stay[] = [];
  const noon = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), 12);
  let sign = signAt(body, new Date(noon));
  let since: Date | null = null;
  for (let i = 1; i <= MAX_DAYS; i++) {
    const day = new Date(noon + i * DAY_MS);
    const next = signAt(body, day);
    if (next === sign) continue;
    result.push({ house: ((sign - sunSign + 12) % 12) + 1, from: since, until: day });
    if (day > to) break;
    sign = next;
    since = day;
  }
  return result;
}

/** @returns null without a birth date or with an unknown sign. */
export function personPeriod(
  zodiacSign: string | null,
  birthDate: Date | null,
  at: Date,
  horizon: Horizon,
): Period | null {
  const sunSign = SIGNS.indexOf(zodiacSign ?? '');
  if (!birthDate || sunSign < 0) return null;
  const { from, to } = readingWindow(at, horizon);
  return {
    yearHouse: (Math.max(0, ageOn(birthDate, at)) % 12) + 1,
    sun: stays(Body.Sun, sunSign, from, readingWindow(at, 'YEAR').to).slice(0, 12),
    jupiter: stays(Body.Jupiter, sunSign, from, to),
    saturn: stays(Body.Saturn, sunSign, from, to),
  };
}
