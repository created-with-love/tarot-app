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
/** The same tags for interpretations written in English. The parser accepts both. */
export const ANSWER_TAG_EN = '[ANSWER]';
export const SUMMARY_TAG_EN = '[SUMMARY]';

export interface ParsedInterpretation extends Interpretation {
  summary: string;
}

const CARD_RE = /^\[(\d{1,2})\]\s*[:.\-—–]?\s*(.*)$/u;
const ANSWER_RE = /^(?:\[(?:ВІДПОВІДЬ|ANSWER)\]|(?:ВІДПОВІДЬ|ANSWER)\s*:)\s*(.*)$/iu;
const SUMMARY_RE = /^(?:\[(?:ПІДСУМОК|SUMMARY)\]|(?:ПІДСУМОК|SUMMARY)\s*:)\s*(.*)$/iu;

/** Removes markdown decoration models like to add: "**[1]**", "### [ВІДПОВІДЬ]", "> ...". */
const stripLead = (t: string) => t.replace(/^[\s#>*_]+/u, '');
const stripRest = (t: string) => t.replace(/^[*_\s]+/u, '').replace(/[*_\s]+$/u, '');

/**
 * Tolerant parser: accepts tags wrapped in markdown, text on the same line as
 * a tag, and "ВІДПОВІДЬ:" style headings. Safe to call on partial (streaming) text.
 */
export function parseInterpretation(raw: string): ParsedInterpretation {
  const cards: Interpretation['cards'] = [];
  let answer = '';
  let summary = '';
  let current: { kind: 'card'; position: number } | { kind: 'answer' } | { kind: 'summary' } | null =
    null;
  let buf: string[] = [];
  let sawTag = false;

  const flush = () => {
    // drop inline markdown emphasis the model may add (**word**, *word*)
    const text = buf.join('\n').trim().replace(/\*\*(.+?)\*\*/gu, '$1').replace(/(^|\s)\*(\S.*?)\*(?=\s|$)/gu, '$1$2');
    buf = [];
    if (!current) return;
    if (current.kind === 'card') {
      const existing = cards.find((c) => c.position === (current as { position: number }).position);
      if (existing) existing.short = text;
      else cards.push({ position: current.position, short: text });
    } else if (current.kind === 'answer') answer = text;
    else summary = text;
  };

  for (const line of raw.split('\n')) {
    const t = stripLead(line.trim());
    let m: RegExpExecArray | null;
    if ((m = CARD_RE.exec(t))) {
      flush();
      current = { kind: 'card', position: Number(m[1]) - 1 };
      sawTag = true;
      const rest = stripRest(m[2]);
      if (rest) buf.push(rest);
    } else if ((m = ANSWER_RE.exec(t))) {
      flush();
      current = { kind: 'answer' };
      sawTag = true;
      const rest = stripRest(m[1]);
      if (rest) buf.push(rest);
    } else if ((m = SUMMARY_RE.exec(t))) {
      flush();
      current = { kind: 'summary' };
      sawTag = true;
      const rest = stripRest(m[1]);
      if (rest) buf.push(rest);
    } else {
      buf.push(line);
    }
  }
  if (!sawTag) {
    // The model ignored the format entirely — keep its text as the answer.
    answer = buf.join('\n').trim();
    buf = [];
  }
  flush();
  return {
    cards: cards.sort((a, b) => a.position - b.position),
    answer,
    summary: summary.replace(/\*+/g, '').replace(/^["«]|["»]$/g, '').trim().slice(0, 120),
  };
}
