import type { Horizon } from '@tarot/shared';

/** The time a reading is about, as [Ukrainian, English] labels. */
export const HORIZON_LABEL: Record<Horizon, [uk: string, en: string]> = {
  NOW: ['Місяць', 'A month'],
  QUARTER: ['3 місяці', '3 months'],
  YEAR: ['Рік', 'A year'],
};
