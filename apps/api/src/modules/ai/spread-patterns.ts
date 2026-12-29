import { getCard, type DrawnCard, type Lang, type Suit, type TarotCard } from '@tarot/shared';
import type { PromptUser } from './prompt-user';

type Pair = Record<Lang, string>;

const SUITS: Record<Suit, { name: Pair; theme: Pair; signs: string[] }> = {
  wands: {
    name: { uk: 'Жезли', en: 'Wands' },
    theme: { uk: 'дія, бажання, енергія', en: 'action, desire, energy' },
    signs: ['Овен', 'Лев', 'Стрілець'],
  },
  cups: {
    name: { uk: 'Кубки', en: 'Cups' },
    theme: { uk: 'почуття і стосунки', en: 'feelings and relationships' },
    signs: ['Рак', 'Скорпіон', 'Риби'],
  },
  swords: {
    name: { uk: 'Мечі', en: 'Swords' },
    theme: { uk: 'думки, сумніви, розмови', en: 'thoughts, doubts, conversations' },
    signs: ['Близнюки', 'Терези', 'Водолій'],
  },
  pentacles: {
    name: { uk: 'Пентаклі', en: 'Pentacles' },
    theme: { uk: 'гроші, робота, побут, тіло', en: 'money, work, home, the body' },
    signs: ['Телець', 'Діва', 'Козеріг'],
  },
};

/** Suits whose elements weaken each other: fire and water, air and earth. */
const OPPOSITE: Record<Suit, Suit> = { wands: 'cups', cups: 'wands', swords: 'pentacles', pentacles: 'swords' };

/** Obstacle and Advice in the five-card spread. */
const OBSTACLE = 1;
const ADVICE = 3;

function countBy<K>(items: K[]): [K, number][] {
  const counts = new Map<K, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

/** How the Advice card's element meets the Obstacle's. Major Arcana have no agreed element, so they say nothing. */
function adviceVersusObstacle(cards: { card: TarotCard }[], lang: Lang): string | null {
  const obstacle = cards[OBSTACLE].card.suit;
  const advice = cards[ADVICE].card.suit;
  if (!obstacle || !advice) return null;
  const en = lang === 'en';
  if (obstacle === advice) {
    return en
      ? 'Obstacle and Advice share a suit: the way out lies in the same area as the problem'
      : 'Перешкода і Порада однієї масті: вихід лежить у тій самій сфері, що й проблема';
  }
  if (OPPOSITE[obstacle] === advice) {
    return en
      ? 'Obstacle and Advice are of opposing elements: the advice asks for something unlike the usual behaviour'
      : 'Перешкода і Порада протилежних стихій: порада вимагає діяти не так, як звично';
  }
  return null;
}

/**
 * What a reader notices before reading single cards: prevailing suit, Major Arcana, reversals, repeated
 * numbers, the person's own cards. Computed here because small models miss or invent such patterns.
 */
export function spreadPatterns(drawn: DrawnCard[], user: PromptUser, lang: Lang): string[] {
  const en = lang === 'en';
  const cards = drawn.map((d) => ({ ...d, card: getCard(d.cardId)! }));
  const nameOf = (c: TarotCard) => (en ? c.nameEn : c.name);
  const lines: string[] = [];

  for (const { card } of cards) {
    if (card.id === user.birthCardId) {
      lines.push(
        en ? `${nameOf(card)} is the person's own birth card` : `${nameOf(card)} — карта народження цієї людини`,
      );
    }
    if (card.id === user.yearCardId) {
      lines.push(en ? `${nameOf(card)} is the person's card of this year` : `${nameOf(card)} — карта року цієї людини`);
    }
  }
  if (cards.length < 3) return lines;

  const majors = cards.filter((c) => c.card.arcana === 'major').length;
  if (majors * 2 > cards.length) {
    lines.push(
      en
        ? `Major Arcana: ${majors} of ${cards.length} — a turning point, not an everyday matter`
        : `Старших арканів: ${majors} з ${cards.length} — це переломний момент, а не буденна справа`,
    );
  } else if (majors === 0) {
    lines.push(
      en
        ? 'No Major Arcana — the matter is in the person’s own hands and everyday choices'
        : 'Старших арканів немає — усе вирішують щоденні дії самої людини',
    );
  }

  const suits = countBy(cards.flatMap((c) => c.card.suit ?? []));
  const [top, second] = suits;
  if (top && top[1] >= 2 && top[1] > (second?.[1] ?? 0)) {
    const suit = SUITS[top[0]];
    const own = !!user.zodiacSign && suit.signs.includes(user.zodiacSign);
    lines.push(
      en
        ? `Prevailing suit: ${suit.name.en} (${top[1]}) — ${suit.theme.en}${own ? '; it is also the element of the person’s sign' : ''}`
        : `Переважає масть: ${suit.name.uk} (${top[1]}) — ${suit.theme.uk}${own ? '; це і стихія знака людини' : ''}`,
    );
  }

  const reversed = cards.filter((c) => c.reversed).length;
  if (reversed * 2 > cards.length) {
    lines.push(
      en
        ? `Reversed: ${reversed} of ${cards.length} — the energy is held back or turned inward`
        : `Перевернутих: ${reversed} з ${cards.length} — енергія стримана або спрямована всередину`,
    );
  }

  const [rank] = countBy(cards.filter((c) => c.card.arcana === 'minor').map((c) => c.card.number));
  if (rank && rank[1] >= 2) {
    const names = cards
      .filter((c) => c.card.arcana === 'minor' && c.card.number === rank[0])
      .map((c) => nameOf(c.card));
    lines.push(en ? `Same rank repeats: ${names.join(', ')}` : `Повторюється те саме число: ${names.join(', ')}`);
  }

  if (cards.length === 5) {
    const line = adviceVersusObstacle(cards, lang);
    if (line) lines.push(line);
  }
  return lines;
}
