import { ANSWER_TAG, getCard, SPREADS, SUMMARY_TAG, type DrawnCard, type SpreadType } from '@tarot/shared';

export const SYSTEM_PROMPT = `Ти — досвідчений, чуйний таролог. Відповідаєш українською мовою, образно, але ясно.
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

export interface PromptUser {
  name?: string | null;
  zodiacSign?: string | null;
}

export function buildUserPrompt(question: string, spreadType: SpreadType, cards: DrawnCard[], user: PromptUser) {
  const spread = SPREADS[spreadType];
  const lines = cards.map((d) => {
    const card = getCard(d.cardId)!;
    const pos = spread.positions[d.position];
    const meaning = d.reversed ? card.reversed : card.upright;
    return `${d.position + 1}. Позиція «${pos.name}» (${pos.meaning}): ${card.name} (${card.nameEn})${
      d.reversed ? ', перевернута' : ''
    } — ключові значення: ${meaning}`;
  });

  const about = [
    user.name && `Ім'я: ${user.name}`,
    user.zodiacSign && `Знак зодіаку: ${user.zodiacSign}`,
  ].filter(Boolean);

  return [
    `Питання: «${question}»`,
    `Розклад: ${spread.title} — ${spread.description}`,
    about.length ? `Про людину: ${about.join('; ')}` : '',
    'Карти:',
    ...lines,
  ]
    .filter(Boolean)
    .join('\n');
}
