import { ANSWER_TAG, ANSWER_TAG_EN, DECK, SUMMARY_TAG, type DrawnCard } from '@tarot/shared';
import { buildUserPrompt, type FollowUpContext } from './prompt';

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
});
