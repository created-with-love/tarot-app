import type { Horizon, Lang } from '@tarot/shared';
import { readingWindow, type Period, type Stay } from './period';

/** What each house is about, in everyday words. Index 0 is the first house. */
const HOUSES: Record<Lang, string>[] = [
  { uk: 'ви самі, нові початки', en: 'you yourself, new beginnings' },
  { uk: 'гроші, те, що ви цінуєте', en: 'money, what you value' },
  { uk: 'розмови, навчання, брати й сестри', en: 'conversations, learning, siblings' },
  { uk: 'оселя, батьки, родина', en: 'home, parents, family' },
  { uk: 'кохання, творчість, діти', en: 'romance, creativity, children' },
  { uk: 'щоденна робота, звички, самопочуття', en: 'daily work, habits, well-being' },
  { uk: 'стосунки, шлюб, партнери', en: 'relationships, marriage, partners' },
  { uk: 'спільні гроші, довіра, глибокі зміни', en: 'shared money, trust, deep change' },
  { uk: 'подорожі, переїзд далеко, вища освіта', en: 'travel, moving far away, higher education' },
  { uk: 'кар’єра, визнання', en: 'career, recognition' },
  { uk: 'друзі, спільноти, мрії', en: 'friends, communities, hopes' },
  { uk: 'відпочинок, завершення, те, що приховане', en: 'rest, endings, what is hidden' },
];

const HORIZON_NAME: Record<Horizon, Record<Lang, string>> = {
  NOW: { uk: 'найближчий місяць', en: 'the coming month' },
  QUARTER: { uk: 'найближчі 3 місяці', en: 'the next 3 months' },
  YEAR: { uk: 'найближчий рік', en: 'the coming year' },
};

function day(date: Date, lang: Lang): string {
  const locale = lang === 'en' ? 'en-GB' : 'uk-UA';
  const dayMonth = date.toLocaleDateString(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return `${dayMonth} ${date.getUTCFullYear()}`;
}

function dates({ from, until }: Stay, lang: Lang): string {
  if (lang === 'en') return from ? `${day(from, lang)} to ${day(until, lang)}` : `now and until ${day(until, lang)}`;
  return from ? `з ${day(from, lang)} до ${day(until, lang)}` : `зараз і до ${day(until, lang)}`;
}

/** The time the reading is about. Given even without a birth date, so the model knows today's date. */
export function horizonLine(at: Date, horizon: Horizon, lang: Lang): string {
  const { from, to } = readingWindow(at, horizon);
  const span = `${HORIZON_NAME[horizon][lang]} (${day(from, lang)} – ${day(to, lang)})`;
  return lang === 'en'
    ? `Time the reading is about: ${span}. If the question names another time, go by the question.`
    : `Про який час гадання: ${span}. Якщо в питанні названо інший час, орієнтуйся на питання.`;
}

const PLANET = {
  sun: { uk: 'Сонце, увага й сили', en: 'the Sun, attention and energy' },
  jupiter: { uk: 'Юпітер, зростання дається легше', en: 'Jupiter, growth comes easier' },
  saturn: { uk: 'Сатурн, потрібні терпіння й порядок', en: 'Saturn, patience and order are needed' },
};

/**
 * The person's period as facts, worked out in code: models get planet positions wrong.
 * One line per house with everything about it, so the model picks the line of the question's topic
 * and reads the dates off it. Given planet by planet, models mixed up which dates went with which house.
 */
export function periodLines(period: Period, lang: Lang): string[] {
  const en = lang === 'en';
  const houses = HOUSES.map((meaning, i) => {
    const n = i + 1;
    const facts = (['sun', 'jupiter', 'saturn'] as const).flatMap((planet) =>
      period[planet].filter((s) => s.house === n).map((s) => `${PLANET[planet][lang]}: ${dates(s, lang)}`),
    );
    if (n === period.yearHouse) facts.push(en ? 'the theme of this year of life' : 'тема цього року життя');
    return `- ${en ? `House ${n}` : `${n}-й дім`} (${meaning[lang]}). ${facts.join('; ')}`;
  });
  return [
    en
      ? 'The person’s houses (solar: the person’s own sign is the first) and what passes through them:'
      : 'Доми людини (сонячні: перший дім — її власний знак) і що ними проходить:',
    ...houses,
  ];
}
