import { CARD_RATIO } from '../TarotCard';

export interface TableLayout {
  cardW: number;
  cardH: number;
  height: number;
  /** centers of each slot, relative to the table's top-left */
  slots: { x: number; y: number }[];
  deck: { x: number; y: number };
}

const LABEL = 34; // room for the position label under each card

/** Lays out N card slots in rows that fit the available width. */
export function computeLayout(count: number, width: number): TableLayout {
  const gap = width < 480 ? 10 : 22;
  const rows: number[] =
    count === 5 ? (width >= 720 ? [5] : [3, 2]) : [count];
  const perRow = Math.max(...rows);
  const maxW = count === 1 ? 210 : count === 3 ? 180 : 155;
  const cardW = Math.floor(Math.min(maxW, (width - gap * (perRow - 1)) / perRow, width * 0.6));
  const cardH = Math.round(cardW * CARD_RATIO);
  const rowH = cardH + LABEL;

  const slots: TableLayout['slots'] = [];
  rows.forEach((n, r) => {
    const rowWidth = n * cardW + (n - 1) * gap;
    const left = (width - rowWidth) / 2;
    for (let i = 0; i < n; i++) {
      slots.push({ x: left + i * (cardW + gap) + cardW / 2, y: r * (rowH + gap) + cardH / 2 + 8 });
    }
  });

  const height = rows.length * rowH + (rows.length - 1) * gap + 16;
  return { cardW, cardH, height, slots, deck: { x: width / 2, y: height / 2 - LABEL / 2 } };
}
