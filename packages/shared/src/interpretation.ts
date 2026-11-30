import type { Interpretation } from './types';

/**
 * The model streams plain text in a simple tagged format so both server
 * and client can parse it incrementally while it is still arriving:
 *
 *   [1]
 *   short meaning of card 1 in its position
 *   [2]
 *   ...
 *   [ВІДПОВІДЬ]
 *   the synthesized answer to the question
 *   [ПІДСУМОК]
 *   3-6 word title for the history sidebar
 */
export const ANSWER_TAG = '[ВІДПОВІДЬ]';
export const SUMMARY_TAG = '[ПІДСУМОК]';

export interface ParsedInterpretation extends Interpretation {
  summary: string;
}

export function parseInterpretation(raw: string): ParsedInterpretation {
  const cards: Interpretation['cards'] = [];
  let answer = '';
  let summary = '';
  let current: { kind: 'card'; position: number } | { kind: 'answer' } | { kind: 'summary' } | null =
    null;
  let buf: string[] = [];

  const flush = () => {
    const text = buf.join('\n').trim();
    buf = [];
    if (!current) return;
    if (current.kind === 'card') cards.push({ position: current.position, short: text });
    else if (current.kind === 'answer') answer = text;
    else summary = text;
  };

  for (const line of raw.split('\n')) {
    const t = line.trim();
    const card = /^\[(\d{1,2})\]$/.exec(t);
    if (card) {
      flush();
      current = { kind: 'card', position: Number(card[1]) - 1 };
    } else if (t.toUpperCase() === ANSWER_TAG) {
      flush();
      current = { kind: 'answer' };
    } else if (t.toUpperCase() === SUMMARY_TAG) {
      flush();
      current = { kind: 'summary' };
    } else {
      buf.push(line);
    }
  }
  flush();
  return { cards, answer, summary: summary.replace(/^["«]|["»]$/g, '').slice(0, 120) };
}
