import {
  ANSWER_TAG,
  ANSWER_TAG_EN,
  DECK,
  STEP_TAG_EN,
  SUMMARY_TAG,
  TOGETHER_TAG,
  TOGETHER_TAG_EN,
  type DrawnCard,
} from '@tarot/shared';
import { buildUserPrompt, systemPrompt, type FollowUpContext } from './prompt';

const card = (i: number, position: number, reversed = false): DrawnCard => ({
  cardId: DECK[i].id,
  position,
  reversed,
});

const earlier: FollowUpContext = {
  question: 'Що чекає на мене в кар’єрі?',
  spreadType: 'THREE',
  cards: [card(17, 0, true), card(5, 1), card(9, 2)],
  answer: 'Попередня відповідь',
  previous: [],
};

/** Lines that look like a card to interpret: "1. …", "2. …". */
const numbered = (prompt: string) => prompt.split('\n').filter((l) => /^\d+\.\s/.test(l));

describe('buildUserPrompt', () => {
  it('numbers every card of a spread and asks for one block per card', () => {
    const prompt = buildUserPrompt('Питання?', 'THREE', [card(1, 0), card(2, 1), card(3, 2)], {});
    expect(numbered(prompt)).toHaveLength(3);
    expect(prompt).toContain('[1]…[3]');
    expect(prompt).toContain(ANSWER_TAG);
    expect(prompt).toContain(SUMMARY_TAG);
  });

  // Regression: earlier cards were numbered like the new one, so models re-read the whole
  // earlier spread as [1]…[3] and never reached the [ANSWER] section.
  it('in a follow-up, numbers only the new card and gives the earlier ones as context', () => {
    const prompt = buildUserPrompt('А що далі?', 'CLARIFY', [card(30, 0)], {}, 'uk', earlier);
    const lines = numbered(prompt);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(DECK[30].name);
    expect(prompt).toContain(`(вже витлумачено) «Минуле»: ${DECK[17].name}, перевернута`);
    expect(prompt).toMatch(/один блок карти \[1\] — лише про нову карту/);
  });

  it('ends with the format reminder in English too', () => {
    const prompt = buildUserPrompt('What next?', 'CLARIFY', [card(30, 0)], {}, 'en', earlier);
    expect(numbered(prompt)).toHaveLength(1);
    expect(prompt.trim().split('\n').at(-1)).toContain(ANSWER_TAG_EN);
  });

  it('gives the profile and the patterns of the spread as facts', () => {
    const user = {
      name: 'Олена',
      zodiacSign: 'Лев',
      birthCardId: 'major-05',
      yearCardId: 'major-11',
      born: 'night' as const,
    };
    const prompt = buildUserPrompt('Питання?', 'THREE', [card(1, 0), card(2, 1), card(5, 2)], user);
    expect(prompt).toContain('- Карта народження (вдача): Ієрофант');
    expect(prompt).toContain('- Карта року (тема цього року): Справедливість');
    expect(prompt).toContain('- Ближче спершу тихо розібратися наодинці');
    expect(prompt).not.toContain('Народження:');
    expect(prompt).toContain('Ієрофант — карта народження цієї людини');
    expect(prompt).toContain('Старших арканів: 3 з 3');
  });

  // Regression: with no name in the prompt, a model greeted the person as "Олексе".
  it('says outright that a guest has no name', () => {
    const prompt = buildUserPrompt('Питання?', 'ONE', [card(1, 0)], { name: '' });
    expect(prompt).toContain("Ім'я: не вказано");
    expect(prompt).not.toContain('Знак зодіаку');
  });

  it('asks how the cards connect only in the five-card spread', () => {
    const five = [0, 1, 2, 3, 4].map((i) => card(i + 30, i));
    expect(buildUserPrompt('Питання?', 'PATH', five, {})).toContain(TOGETHER_TAG);
    expect(systemPrompt('uk', 'PATH')).toContain(TOGETHER_TAG);
    expect(systemPrompt('en', 'THREE')).not.toContain(TOGETHER_TAG_EN);
    expect(systemPrompt('en', 'THREE')).toContain(STEP_TAG_EN);
  });
});
