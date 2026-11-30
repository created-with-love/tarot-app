export type SpreadType = 'ONE' | 'THREE' | 'PATH';

export interface SpreadPosition {
  name: string;
  meaning: string;
}

export interface Spread {
  type: SpreadType;
  title: string;
  description: string;
  positions: SpreadPosition[];
}

export const SPREADS: Record<SpreadType, Spread> = {
  ONE: {
    type: 'ONE',
    title: 'Одна карта',
    description: 'Коротка порада на сьогодні або відповідь на просте питання',
    positions: [{ name: 'Відповідь', meaning: 'головна енергія ситуації та порада' }],
  },
  THREE: {
    type: 'THREE',
    title: 'Три карти',
    description: 'Минуле, теперішнє і майбутнє ситуації',
    positions: [
      { name: 'Минуле', meaning: 'що привело до ситуації' },
      { name: 'Теперішнє', meaning: 'що відбувається зараз' },
      { name: 'Майбутнє', meaning: 'куди веде поточний шлях' },
    ],
  },
  PATH: {
    type: 'PATH',
    title: 'Шлях',
    description: 'Глибший розклад з порадою і ймовірним результатом',
    positions: [
      { name: 'Суть', meaning: 'серце питання' },
      { name: 'Перешкода', meaning: 'що заважає' },
      { name: 'Прихований вплив', meaning: 'що діє непомітно' },
      { name: 'Порада', meaning: 'як варто діяти' },
      { name: 'Результат', meaning: 'ймовірний підсумок, якщо слідувати пораді' },
    ],
  },
};

export const SPREAD_TYPES = Object.keys(SPREADS) as SpreadType[];
