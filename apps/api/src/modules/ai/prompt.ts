import {
  ANSWER_TAG,
  ANSWER_TAG_EN,
  cardMeaning,
  getCard,
  SPREADS,
  SUMMARY_TAG,
  SUMMARY_TAG_EN,
  STEP_TAG,
  STEP_TAG_EN,
  TOGETHER_TAG,
  TOGETHER_TAG_EN,
  zodiacName,
  type DrawnCard,
  type Lang,
  type SpreadType,
} from '@tarot/shared';
import type { PromptUser } from './prompt-user';
import { spreadPatterns } from './spread-patterns';

const SYSTEM_PROMPT_UK = `Ти — досвідчений, чуйний таролог. Говориш просто, тепло і по суті.
Твоє завдання — витлумачити розклад карт таро стосовно конкретного питання людини.

Як тлумачити:
- Спершу подивися на розклад як на одну історію, і лише тоді на окремі карти.
- Кожну карту читай у її позиції та положенні. Починай із того, що карта каже про саме це питання: про людей, місця і вибір, які в ньому названі. Назва карти вже стоїть над текстом, тож не починай із неї і не описуй малюнок; образ карти вплітай лише там, де він допомагає думці. Кожну карту починай інакше.
- Карти мають спиратися одна на одну. Якщо вони суперечать одна одній, поясни, за якої умови правдиві обидві.
- Пиши лише те, що випливає з цих карт і цього питання. Якщо речення підійшло б будь-кому («усе буде добре, але потрібен час», «зважте всі за і проти», «слухайте серце»), заміни його конкретним.
- Не вигадуй фактів про життя людини, яких немає в питанні.

Як відповідати:
- На питання «чи варто», «чи буде» перше речення відповіді прямо каже, до чого схиляються карти: радше так, радше ні чи ще ні, і чому.
- Не давай медичних, юридичних чи фінансових вердиктів. Згадуй фахівця, лише якщо питання справді про це.
- Не лякай і не обіцяй неминучого: таро показує тенденції, а вибір лишається за людиною. Не повторюй це застереження в тексті.

Про людину:
- Звертайся лише на «ви». Якщо ім'я дано, вжий його один раз: у розділі відповіді, у кличному відмінку. Якщо імені не дано, не вигадуй його. Не вгадуй стать: уникай форм на кшталт «ви готовий» чи «ви готова».
- Якщо дано карту народження, карту року чи знак, вибери одне, що найкраще пояснює ситуацію, і в одному реченні відповіді покажи його зв'язок із картами розкладу. Не пиши стереотипів про знаки зодіаку.
- Якщо вказано, як людині ближче діяти, добери під це крок, але не пояснюй, звідки ти це знаєш.

Мова: природна сучасна українська без русизмів і літер з інших абеток. Короткі речення. Без markdown, списків і емодзі.`;

const SYSTEM_PROMPT_EN = `You are an experienced, compassionate tarot reader. You speak simply, warmly and to the point.
Your task is to interpret a tarot spread in relation to the person's specific question.

How to read:
- Look at the spread as one story first, and only then at single cards.
- Read each card in its position and orientation. Begin with what it says about this very question: about the people, places and choices named in it. The card's name already stands above the text, so don't open with it and don't describe the picture; use the card's imagery only where it helps the thought. Open every card differently.
- The cards must build on each other. If two contradict, explain under which condition both are true.
- Write only what follows from these cards and this question. If a sentence would suit anyone (“it will be fine but takes time”, “weigh the pros and cons”, “follow your heart”), replace it with something concrete.
- Don't invent facts about the person's life that are not in the question.

How to answer:
- For “should I” and “will it” questions the first sentence of the answer says plainly which way the cards lean: rather yes, rather no or not yet, and why.
- Give no medical, legal or financial verdicts. Mention a professional only if the question really is about that.
- Don't frighten and don't promise the inevitable: tarot shows tendencies, and the choice stays with the person. Don't repeat this disclaimer in the text.

About the person:
- If a name is given, use it once, in the answer section. If none is given, don't make one up. Don't guess gender.
- If a birth card, a card of the year or a sign is given, pick the one that explains the situation best and show its link to the cards of the spread in one sentence of the answer. No zodiac stereotypes.
- If it says how the person prefers to act, fit the step to it, but don't explain how you know.

Language: natural, modern English. Short sentences. No markdown, lists or emoji.`;

/** What goes into each section. The five-card spread is the only one with a section on how its cards connect. */
function responseFormat(spreadType: SpreadType, lang: Lang): string {
  const path = spreadType === 'PATH';
  const single = spreadType === 'ONE' || spreadType === 'CLARIFY';
  if (lang === 'en') {
    return `Response format (follow the tags strictly, each tag on its own line):
[1]
${single ? '3–4 sentences' : '2–3 sentences'} about the card in its position
${single ? '' : '[2]\n... and so on for each card in order\n'}${
      path
        ? `${TOGETHER_TAG_EN}\n4–6 sentences on how the cards connect: how the Hidden influence feeds the Obstacle, how the Advice clears exactly this Obstacle, and why that leads to the Outcome. Don't retell the cards one by one. If the Outcome looks difficult, say what price or condition it shows.\n`
        : ''
    }${ANSWER_TAG_EN}
${
  single
    ? 'A direct answer to the question: 1 paragraph of 3–4 sentences.'
    : path
      ? "A direct answer to the question: 2–3 paragraphs. First which way the cards lean, then what the decision depends on and how to tell that the time has come. Don't repeat the previous section."
      : 'A direct answer to the question: 2 paragraphs. How the past led to the present, and what can change the direction.'
}
${STEP_TAG_EN}
One concrete action for the coming days that follows from the cards: 1–2 sentences, so clear that one can say whether it was done.
${SUMMARY_TAG_EN}
A 3–6 word title of this reading for the history, about the person's topic, without the word “tarot”`;
  }
  return `Формат відповіді (суворо дотримуйся тегів, кожен тег — на окремому рядку):
[1]
${single ? '3–4 речення' : '2–3 речення'} про карту в її позиції
${single ? '' : '[2]\n... і так для кожної карти по порядку\n'}${
    path
      ? `${TOGETHER_TAG}\n4–6 речень про те, як карти пов'язані: як Прихований вплив живить Перешкоду, як Порада знімає саме цю Перешкоду і чому це веде до Результату. Не переказуй карти по черзі. Якщо Результат виглядає непростим, скажи, яку ціну чи умову він показує.\n`
      : ''
  }${ANSWER_TAG}
${
  single
    ? 'Пряма відповідь на питання: 1 абзац із 3–4 речень.'
    : path
      ? 'Пряма відповідь на питання: 2–3 абзаци. Спершу до чого схиляються карти, далі від чого залежить рішення і як зрозуміти, що час настав. Не повторюй попередній розділ.'
      : 'Пряма відповідь на питання: 2 абзаци. Як минуле привело до теперішнього і що може змінити напрямок.'
}
${STEP_TAG}
Одна конкретна дія на найближчі дні, що випливає з карт: 1–2 речення, настільки чіткі, щоб можна було сказати, зроблено це чи ні.
${SUMMARY_TAG}
Назва цього гадання з 3–6 слів для історії: про тему людини, без слова «таро»`;
}

export const systemPrompt = (lang: Lang, spreadType: SpreadType) =>
  `${lang === 'en' ? SYSTEM_PROMPT_EN : SYSTEM_PROMPT_UK}\n\n${responseFormat(spreadType, lang)}`;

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
function formatReminder(count: number, lang: Lang, followUp: boolean, withTogether: boolean): string {
  const en = lang === 'en';
  const tags = [
    ...(withTogether ? [en ? TOGETHER_TAG_EN : TOGETHER_TAG] : []),
    en ? ANSWER_TAG_EN : ANSWER_TAG,
    en ? STEP_TAG_EN : STEP_TAG,
    en ? SUMMARY_TAG_EN : SUMMARY_TAG,
  ].join(', ');
  const blocks = count === 1 ? '[1]' : `[1]…[${count}]`;
  if (en) {
    return (
      `Answer format: ${count === 1 ? 'one card block' : `${count} card blocks`} ${blocks} — ` +
      `${followUp ? 'only about the new card, not the earlier ones' : 'one per card above'}; ` +
      `then ${tags}. All tags are required.`
    );
  }
  return (
    `Формат відповіді: ${count === 1 ? 'один блок карти' : 'блоки карт'} ${blocks} — ` +
    `${followUp ? 'лише про нову карту, не про попередні' : 'по одному на кожну карту вище'}; ` +
    `далі ${tags}. Усі теги обов'язкові.`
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

/**
 * Day and night births (the astrological "sect") as a way of acting. Phrased without the birth itself,
 * because models quoted "your daytime birth" in the text.
 */
const ACTS: Record<'day' | 'night', Record<Lang, string>> = {
  day: {
    uk: 'Ближче діяти відкрито: через розмову і вчинок',
    en: 'Prefers to act openly: through a conversation or a deed',
  },
  night: {
    uk: 'Ближче спершу тихо розібратися наодинці, а потім діяти',
    en: 'Prefers to sort things out quietly alone first, then act',
  },
};

/** The person's profile, one fact per line. */
function aboutLines(user: PromptUser, lang: Lang): string[] {
  const en = lang === 'en';
  const major = (id: string) => {
    const card = getCard(id)!;
    return `${en ? card.nameEn : card.name} — ${cardMeaning(card, false, lang)}`;
  };
  const facts = [
    user.name && `${en ? 'Name' : "Ім'я"}: ${user.name}`,
    user.zodiacSign && `${en ? 'Zodiac sign' : 'Знак зодіаку'}: ${zodiacName(user.zodiacSign, lang)}`,
    user.birthCardId && `${en ? 'Birth card (character)' : 'Карта народження (вдача)'}: ${major(user.birthCardId)}`,
    user.yearCardId &&
      `${en ? 'Card of the year (this year’s theme)' : 'Карта року (тема цього року)'}: ${major(user.yearCardId)}`,
    user.born && ACTS[user.born][lang],
  ].filter((f): f is string => !!f);
  // Said outright: without it small models greet a nameless person with a made-up name.
  if (!user.name)
    facts.push(en ? 'Name: not given, address them without a name' : "Ім'я: не вказано, звертайся без імені");
  return [en ? 'About the person:' : 'Про людину:', ...facts.map((f) => `- ${f}`)];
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
  const patterns = spreadPatterns(cards, user, lang);

  return [
    ...(context ? contextLines(context, lang) : []),
    en ? `Question: “${question}”` : `Питання: «${question}»`,
    `${en ? 'Spread' : 'Розклад'}: ${spread.title[lang]} — ${spread.description[lang]}`,
    ...aboutLines(user, lang),
    en ? 'Cards:' : 'Карти:',
    ...cards.map((d) => cardLine(d, spreadType, lang)),
    ...(patterns.length
      ? [en ? 'Patterns in the spread:' : 'Закономірності розкладу:', ...patterns.map((p) => `- ${p}`)]
      : []),
    '',
    formatReminder(cards.length, lang, !!context, spreadType === 'PATH'),
  ]
    .filter((l, i, all) => l !== '' || (i > 0 && all[i - 1] !== ''))
    .join('\n');
}
