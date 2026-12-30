import {
  ANSWER_TAG,
  ANSWER_TAG_EN,
  cardMeaning,
  cardName,
  getCard,
  PERIOD_TAG,
  PERIOD_TAG_EN,
  STEP_TAG,
  STEP_TAG_EN,
  SUMMARY_TAG,
  SUMMARY_TAG_EN,
  TOGETHER_TAG,
  TOGETHER_TAG_EN,
} from '@tarot/shared';
import type { InterpretRequest } from './ai.types';
import { hasPeriodSection } from './prompt';

const WORD_DELAY_MS = 15;

/**
 * Offline stand-in for the model, used when GEMINI_API_KEY is not set, so the app is fully
 * usable in development. Produces text in the same tagged format and streams it word by word.
 */
export async function* mockInterpretation(req: InterpretRequest): AsyncGenerator<string> {
  const lang = req.lang ?? 'uk';
  const en = lang === 'en';
  const parts: string[] = [];
  for (const d of req.cards) {
    const card = getCard(d.cardId)!;
    const name = cardName(card, lang);
    const meaning = cardMeaning(card, d.reversed, lang);
    parts.push(
      en
        ? `[${d.position + 1}]\n${name}${d.reversed ? ' reversed' : ''} speaks of ${meaning}.`
        : `[${d.position + 1}]\n${name}${d.reversed ? ' у перевернутому положенні' : ''} говорить про ${meaning}.`,
    );
  }
  const context = req.context
    ? en
      ? ' This clarifies the earlier reading.'
      : ' Це уточнення до попереднього гадання.'
    : '';
  if (req.spreadType === 'PATH') {
    parts.push(
      en
        ? `${TOGETHER_TAG_EN}\nThe advice clears the obstacle, and that opens the way to the outcome.`
        : `${TOGETHER_TAG}\nПорада знімає перешкоду, і це відкриває шлях до результату.`,
    );
  }
  parts.push(
    en
      ? `${ANSWER_TAG_EN}\nThe cards suggest looking at your question “${req.question}” calmly and honestly.${context} ` +
          'This is a test interpretation: add GEMINI_API_KEY to get a real answer.'
      : `${ANSWER_TAG}\nКарти радять поглянути на ваше питання «${req.question}» спокійно і чесно.${context} ` +
          'Це тестове тлумачення: додайте GEMINI_API_KEY, щоб отримати справжню відповідь.',
  );
  if (hasPeriodSection(req)) {
    const house = req.user.period!.jupiter[0].house;
    parts.push(
      en
        ? `${PERIOD_TAG_EN}\nJupiter is in your house ${house}: growth comes easier there now.`
        : `${PERIOD_TAG}\nЮпітер іде вашим ${house}-м домом: зростання там дається легше.`,
    );
  }
  parts.push(
    en
      ? `${STEP_TAG_EN}\nWrite down one thing you can do today.`
      : `${STEP_TAG}\nЗапишіть одну справу, яку можна зробити сьогодні.`,
    `${en ? SUMMARY_TAG_EN : SUMMARY_TAG}\n${req.question.slice(0, 40)}`,
  );
  for (const word of parts.join('\n').split(/(?<=\s)/)) {
    await new Promise((r) => setTimeout(r, WORD_DELAY_MS));
    yield word;
  }
}
