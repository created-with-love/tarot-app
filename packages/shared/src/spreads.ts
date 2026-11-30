import type { L10n } from './lang';

export type SpreadType = 'ONE' | 'THREE' | 'PATH' | 'CLARIFY';

export interface SpreadPosition {
  name: L10n;
  meaning: L10n;
}

export interface Spread {
  type: SpreadType;
  title: L10n;
  description: L10n;
  positions: SpreadPosition[];
}

export const SPREADS: Record<SpreadType, Spread> = {
  ONE: {
    type: 'ONE',
    title: { uk: 'Одна карта', en: 'One card' },
    description: {
      uk: 'Коротка порада на сьогодні або відповідь на просте питання',
      en: 'Quick advice for today or an answer to a simple question',
    },
    positions: [
      {
        name: { uk: 'Відповідь', en: 'Answer' },
        meaning: { uk: 'головна енергія ситуації та порада', en: 'the core energy of the situation and advice' },
      },
    ],
  },
  THREE: {
    type: 'THREE',
    title: { uk: 'Три карти', en: 'Three cards' },
    description: { uk: 'Минуле, теперішнє і майбутнє ситуації', en: 'The past, present and future of the situation' },
    positions: [
      { name: { uk: 'Минуле', en: 'Past' }, meaning: { uk: 'що привело до ситуації', en: 'what led to the situation' } },
      { name: { uk: 'Теперішнє', en: 'Present' }, meaning: { uk: 'що відбувається зараз', en: 'what is happening now' } },
      { name: { uk: 'Майбутнє', en: 'Future' }, meaning: { uk: 'куди веде поточний шлях', en: 'where the current path leads' } },
    ],
  },
  PATH: {
    type: 'PATH',
    title: { uk: 'Шлях', en: 'Path' },
    description: {
      uk: 'Глибший розклад з порадою і ймовірним результатом',
      en: 'A deeper spread with advice and a likely outcome',
    },
    positions: [
      { name: { uk: 'Суть', en: 'Heart' }, meaning: { uk: 'серце питання', en: 'the heart of the question' } },
      { name: { uk: 'Перешкода', en: 'Obstacle' }, meaning: { uk: 'що заважає', en: 'what stands in the way' } },
      {
        name: { uk: 'Прихований вплив', en: 'Hidden influence' },
        meaning: { uk: 'що діє непомітно', en: 'what works unseen' },
      },
      { name: { uk: 'Порада', en: 'Advice' }, meaning: { uk: 'як варто діяти', en: 'how to act' } },
      {
        name: { uk: 'Результат', en: 'Outcome' },
        meaning: { uk: 'ймовірний підсумок, якщо слідувати пораді', en: 'the likely result if the advice is followed' },
      },
    ],
  },
  CLARIFY: {
    type: 'CLARIFY',
    title: { uk: 'Уточнення', en: 'Clarification' },
    description: {
      uk: 'Одна додаткова карта до попереднього розкладу',
      en: 'One extra card added to the earlier spread',
    },
    positions: [
      {
        name: { uk: 'Уточнення', en: 'Clarification' },
        meaning: {
          uk: 'відповідь на уточнююче питання в контексті попереднього розкладу',
          en: 'the answer to the follow-up question in the light of the earlier spread',
        },
      },
    ],
  },
};

/** Spreads a user can pick for a new question (CLARIFY only follows an earlier reading). */
export const SPREAD_TYPES: SpreadType[] = ['ONE', 'THREE', 'PATH'];

/** Follow-up questions allowed per reading. */
export const MAX_FOLLOW_UPS = 3;
