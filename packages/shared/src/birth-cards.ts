/**
 * Tarot birth cards: day + month + year, then the digits of the sum are added until the result
 * names one of the 22 Major Arcana (22 stands for The Fool, card 0).
 */
function majorFor(day: number, month: number, year: number): string {
  let n = day + month + year;
  while (n > 22) n = [...String(n)].reduce((sum, digit) => sum + Number(digit), 0);
  return `major-${String(n % 22).padStart(2, '0')}`;
}

const parse = (isoDate: string) => /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)?.slice(1).map(Number);

/** Card id of the Major Arcana a person was born under. Accepts "YYYY-MM-DD". */
export function birthCardId(isoDate: string): string | null {
  const p = parse(isoDate);
  return p ? majorFor(p[2], p[1], p[0]) : null;
}

/** Card id of the person's Major Arcana for the given calendar year. */
export function yearCardId(isoDate: string, year: number): string | null {
  const p = parse(isoDate);
  return p ? majorFor(p[2], p[1], year) : null;
}

/** Roughly whether the sun was up ("HH:mm"). The exact answer needs a birthplace, which we don't ask for. */
export function bornBy(time: string): 'day' | 'night' {
  const hour = Number(time.slice(0, 2));
  return hour >= 6 && hour < 18 ? 'day' : 'night';
}
