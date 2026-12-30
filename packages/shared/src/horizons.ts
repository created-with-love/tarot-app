/** The stretch of time a reading is about, chosen next to the question. */
export const HORIZONS = ['NOW', 'QUARTER', 'YEAR'] as const;
export type Horizon = (typeof HORIZONS)[number];

/** Length of each horizon in calendar months. */
export const HORIZON_MONTHS: Record<Horizon, number> = { NOW: 1, QUARTER: 3, YEAR: 12 };
