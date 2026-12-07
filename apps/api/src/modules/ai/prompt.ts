import {
  ANSWER_TAG,
  ANSWER_TAG_EN,
  cardMeaning,
  getCard,
  SPREADS,
  SUMMARY_TAG,
  SUMMARY_TAG_EN,
  zodiacName,
  type DrawnCard,
  type Lang,
  type SpreadType,
} from '@tarot/shared';

const SYSTEM_PROMPT_UK = `Ти — досвідчений, чуйний таролог. Відповідаєш українською мовою, образно, але ясно.
Твоє завдання — витлумачити розклад карт таро стосовно конкретного питання людини.

Правила:
- Тлумач кожну карту саме в її позиції розкладу і з урахуванням того, пряма вона чи перевернута.
- Пов'язуй значення карт з питанням, а не переказуй загальні описи.
- Не давай медичних, юридичних чи фінансових вердиктів; у таких темах м'яко порадь звернутися до фахівця.
- Не лякай і не обіцяй неминучого: таро показує тенденції та можливості, а вибір лишається за людиною.
- Без markdown-заголовків, списків і емодзі.

Формат відповіді (суворо дотримуйся тегів, кожен тег — на окремому рядку):
[1]
2–3 речення про першу карту в її позиції
[2]
... і так для кожної карти по порядку
${ANSWER_TAG}
Цілісна відповідь на питання: 1–3 абзаци, синтез усіх карт і конкретна порада.
${SUMMARY_TAG}
Назва цього гадання з 3–6 слів для історії`;

const SYSTEM_PROMPT_EN = `You are an experienced, compassionate tarot reader. You answer in English, with imagery but clearly.
Your task is to interpret a tarot spread in relation to the person's specific question.

Rules:
- Read each card in its position in the spread, taking into account whether it is upright or reversed.
- Tie the cards' meanings to the question instead of retelling generic descriptions.
- Give no medical, legal or financial verdicts; on such topics gently suggest seeing a professional.
- Don't frighten and don't promise the inevitable: tarot shows tendencies and possibilities, and the choice stays with the person.
- No markdown headings, lists or emoji.

Response format (follow the tags strictly, each tag on its own line):
[1]
2–3 sentences about the first card in its position
[2]
... and so on for each card in order
${ANSWER_TAG_EN}
A whole answer to the question: 1–3 paragraphs, a synthesis of all the cards and concrete advice.
${SUMMARY_TAG_EN}
A 3–6 word title of this reading for the history`;

export const systemPrompt = (lang: Lang) => (lang === 'en' ? SYSTEM_PROMPT_EN : SYSTEM_PROMPT_UK);

export interface PromptUser {
  name?: string | null;
  zodiacSign?: string | null;
}

/** An earlier reading that a follow-up question builds on. */
export interface FollowUpContext {
  question: string;
  spreadType: SpreadType;
  cards: DrawnCard[];
  answer: string;
  /** Earlier follow-ups to the same reading, oldest first. */
  previous: { question: string; card: DrawnCard; answer: string }[];
}

function cardLine(d: DrawnCard, spreadType: SpreadType, lang: Lang, index = d.position + 1) {
  const card = getCard(d.cardId)!;
  const pos = SPREADS[spreadType].positions[d.position];
  if (lang === 'en') {
    return `${index}. Position “${pos.name.en}” (${pos.meaning.en}): ${card.nameEn}${
      d.reversed ? ', reversed' : ''
    } — key meanings: ${cardMeaning(card, d.reversed, 'en')}`;
  }
  return `${index}. Позиція «${pos.name.uk}» (${pos.meaning.uk}): ${card.name} (${card.nameEn})${
    d.reversed ? ', перевернута' : ''
  } — ключові значення: ${cardMeaning(card, d.reversed, 'uk')}`;
}

/**
 * A card of the earlier spread, given as context. Deliberately not numbered like the cards
 * to interpret: when it was ("1. Position …"), models re-read the whole earlier spread as
 * [1]…[3] and ran out of output before the [ANSWER] section.
 */
function earlierCardLine(d: DrawnCard, spreadType: SpreadType, lang: Lang) {
  const card = getCard(d.cardId)!;
  const pos = SPREADS[spreadType].positions[d.position];
  return lang === 'en'
    ? `- (already read) “${pos.name.en}”: ${card.nameEn}${d.reversed ? ', reversed' : ''}`
    : `- (вже витлумачено) «${pos.name.uk}»: ${card.name}${d.reversed ? ', перевернута' : ''}`;
}

/** Restates the expected tags at the end of the prompt, where models weigh instructions most. */
function formatReminder(count: number, lang: Lang, followUp: boolean): string {
  const blocks = count === 1 ? '[1]' : `[1]…[${count}]`;
  if (lang === 'en') {
    return (
      `Answer format: ${count === 1 ? 'one card block' : `${count} card blocks`} ${blocks} — ` +
      `${followUp ? 'only about the new card, not the earlier ones' : 'one per card above'}; ` +
      `then ${ANSWER_TAG_EN} and ${SUMMARY_TAG_EN}. Both tags are required.`
    );
  }
  return (
    `Формат відповіді: ${count === 1 ? 'один блок карти' : 'блоки карт'} ${blocks} — ` +
    `${followUp ? 'лише про нову карту, не про попередні' : 'по одному на кожну карту вище'}; ` +
    `далі ${ANSWER_TAG} і ${SUMMARY_TAG}. Обидва теги обов'язкові.`
  );
}

function contextLines(ctx: FollowUpContext, lang: Lang): string[] {
  const en = lang === 'en';
  const spread = SPREADS[ctx.spreadType];
  const lines = [
    en
      ? 'This is a follow-up question to an earlier reading. One extra card has been drawn for it.'
      : 'Це уточнююче питання до попереднього гадання. Для нього витягнуто одну додаткову карту.',
    en ? `Earlier question: “${ctx.question}”` : `Попереднє питання: «${ctx.question}»`,
    `${en ? 'Earlier spread' : 'Попередній розклад'}: ${spread.title[lang]}`,
    ...ctx.cards.map((c) => earlierCardLine(c, ctx.spreadType, lang)),
    `${en ? 'Earlier answer' : 'Попередня відповідь'}: ${ctx.answer}`,
  ];
  ctx.previous.forEach((p, i) => {
    const card = getCard(p.card.cardId)!;
    const name = en ? card.nameEn : card.name;
    const rev = p.card.reversed ? (en ? ', reversed' : ', перевернута') : '';
    lines.push(
      en
        ? `Follow-up ${i + 1}: “${p.question}” — card ${name}${rev}. Answer: ${p.answer}`
        : `Уточнення ${i + 1}: «${p.question}» — карта ${name}${rev}. Відповідь: ${p.answer}`,
    );
  });
  lines.push(
    en
      ? 'Interpret the new card in the light of the earlier cards and answer. Do not retell the earlier reading; add what is new, and say plainly if the new card supports or changes the earlier advice.'
      : 'Тлумач нову карту у світлі попередніх карт і відповіді. Не переказуй попереднє гадання; додай нове і прямо скажи, чи нова карта підтверджує, чи змінює попередню пораду.',
    '',
  );
  return lines;
}

export function buildUserPrompt(
  question: string,
  spreadType: SpreadType,
  cards: DrawnCard[],
  user: PromptUser,
  lang: Lang = 'uk',
  context?: FollowUpContext,
) {
  const en = lang === 'en';
  const spread = SPREADS[spreadType];
  const about = [
    user.name && `${en ? 'Name' : "Ім'я"}: ${user.name}`,
    user.zodiacSign && `${en ? 'Zodiac sign' : 'Знак зодіаку'}: ${zodiacName(user.zodiacSign, lang)}`,
  ].filter(Boolean);

  return [
    ...(context ? contextLines(context, lang) : []),
    en ? `Question: “${question}”` : `Питання: «${question}»`,
    `${en ? 'Spread' : 'Розклад'}: ${spread.title[lang]} — ${spread.description[lang]}`,
    about.length ? `${en ? 'About the person' : 'Про людину'}: ${about.join('; ')}` : '',
    en ? 'Cards:' : 'Карти:',
    ...cards.map((d) => cardLine(d, spreadType, lang)),
    '',
    formatReminder(cards.length, lang, !!context),
  ]
    .filter((l, i, all) => l !== '' || (i > 0 && all[i - 1] !== ''))
    .join('\n');
}
