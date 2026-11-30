/** [name, last day of sign as month*100+day] — ordered through the year */
const SIGNS: [string, number][] = [
  ['Козеріг', 119], ['Водолій', 218], ['Риби', 320], ['Овен', 419],
  ['Телець', 520], ['Близнюки', 620], ['Рак', 722], ['Лев', 822],
  ['Діва', 922], ['Терези', 1022], ['Скорпіон', 1121], ['Стрілець', 1221],
  ['Козеріг', 1231],
];

/** Accepts "YYYY-MM-DD". */
export function zodiacSign(isoDate: string): string | null {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return null;
  const key = Number(m[1]) * 100 + Number(m[2]);
  return SIGNS.find(([, end]) => key <= end)?.[0] ?? null;
}

const SIGN_EN: Record<string, string> = {
  Козеріг: 'Capricorn', Водолій: 'Aquarius', Риби: 'Pisces', Овен: 'Aries',
  Телець: 'Taurus', Близнюки: 'Gemini', Рак: 'Cancer', Лев: 'Leo',
  Діва: 'Virgo', Терези: 'Libra', Скорпіон: 'Scorpio', Стрілець: 'Sagittarius',
};

/** Signs are stored in Ukrainian; this gives the name in the UI language. */
export const zodiacName = (sign: string, lang: 'uk' | 'en') => (lang === 'en' ? (SIGN_EN[sign] ?? sign) : sign);
