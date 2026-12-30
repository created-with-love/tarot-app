import type { Interpretation } from './types';

/**
 * The model streams plain text in a simple tagged format so both server
 * and client can parse it incrementally while it is still arriving:
 *
 *   [1]
 *   short meaning of card 1 in its position
 *   [2]
 *   ...
 *   [РАЗОМ]          (five-card spread only)
 *   how the cards work together
 *   [ВІДПОВІДЬ]
 *   the synthesized answer to the question
 *   [ПЕРІОД]         (only when the person gave a birth date)
 *   what the current period brings to the question
 *   [КРОК]
 *   one concrete thing to do
 *   [ПІДСУМОК]
 *   3-6 word title for the history sidebar
 */
export const ANSWER_TAG = '[ВІДПОВІДЬ]';
export const SUMMARY_TAG = '[ПІДСУМОК]';
export const TOGETHER_TAG = '[РАЗОМ]';
export const PERIOD_TAG = '[ПЕРІОД]';
export const STEP_TAG = '[КРОК]';
/** The same tags for interpretations written in English. The parser accepts both. */
export const ANSWER_TAG_EN = '[ANSWER]';
export const SUMMARY_TAG_EN = '[SUMMARY]';
export const TOGETHER_TAG_EN = '[TOGETHER]';
export const PERIOD_TAG_EN = '[PERIOD]';
export const STEP_TAG_EN = '[STEP]';

export interface ParsedInterpretation extends Interpretation {
  summary: string;
}

const CARD_RE = /^\[(\d{1,2})\]\s*[:.\-—–]?\s*(.*)$/u;
const ANSWER_RE = /^(?:\[(?:ВІДПОВІДЬ|ANSWER)\]|(?:ВІДПОВІДЬ|ANSWER)\s*:)\s*(.*)$/iu;
// Brackets required: "Крок: …" may well start an ordinary sentence of the answer.
const TOGETHER_RE = /^\[(?:РАЗОМ|TOGETHER)\]\s*[:.\-—–]?\s*(.*)$/iu;
const PERIOD_RE = /^\[(?:ПЕРІОД|PERIOD)\]\s*[:.\-—–]?\s*(.*)$/iu;
const STEP_RE = /^\[(?:КРОК|STEP)\]\s*[:.\-—–]?\s*(.*)$/iu;
const SUMMARY_RE = /^(?:\[(?:ПІДСУМОК|SUMMARY)\]|(?:ПІДСУМОК|SUMMARY)\s*:)\s*(.*)$/iu;

type Section = 'together' | 'answer' | 'period' | 'step' | 'summary';
const SECTIONS: [Section, RegExp][] = [
  ['together', TOGETHER_RE],
  ['answer', ANSWER_RE],
  ['period', PERIOD_RE],
  ['step', STEP_RE],
  ['summary', SUMMARY_RE],
];

/** Removes markdown decoration models like to add: "**[1]**", "### [ВІДПОВІДЬ]", "> ...". */
const stripLead = (t: string) => t.replace(/^[\s#>*_]+/u, '');
const stripRest = (t: string) => t.replace(/^[*_\s]+/u, '').replace(/[*_\s]+$/u, '');

/**
 * Tolerant parser: accepts tags wrapped in markdown, text on the same line as
 * a tag, and "ВІДПОВІДЬ:" style headings. Safe to call on partial (streaming) text.
 */
export function parseInterpretation(raw: string): ParsedInterpretation {
  const cards: Interpretation['cards'] = [];
  const sections: Record<Section, string> = { together: '', answer: '', period: '', step: '', summary: '' };
  let current: number | Section | null = null; // a card's position, or a named section
  let buf: string[] = [];
  let sawTag = false;

  const flush = () => {
    // drop inline markdown emphasis the model may add (**word**, *word*)
    const text = buf.join('\n').trim().replace(/\*\*(.+?)\*\*/gu, '$1').replace(/(^|\s)\*(\S.*?)\*(?=\s|$)/gu, '$1$2');
    buf = [];
    if (current === null) return;
    if (typeof current === 'string') {
      sections[current] = text;
      return;
    }
    const position = current;
    const existing = cards.find((c) => c.position === position);
    if (existing) existing.short = text;
    else cards.push({ position, short: text });
  };
  const start = (next: number | Section, sameLine: string) => {
    flush();
    current = next;
    sawTag = true;
    const rest = stripRest(sameLine);
    if (rest) buf.push(rest);
  };

  for (const line of raw.split('\n')) {
    const t = stripLead(line.trim());
    const card = CARD_RE.exec(t);
    if (card) {
      start(Number(card[1]) - 1, card[2]);
      continue;
    }
    const section = SECTIONS.map(([name, re]) => ({ name, match: re.exec(t) })).find((s) => s.match);
    if (section) start(section.name, section.match![1]);
    else buf.push(line);
  }
  if (!sawTag) {
    // The model ignored the format entirely — keep its text as the answer.
    sections.answer = buf.join('\n').trim();
    buf = [];
  }
  flush();
  return {
    cards: cards.sort((a, b) => a.position - b.position),
    ...(sections.together && { together: sections.together }),
    answer: sections.answer,
    ...(sections.period && { period: sections.period }),
    ...(sections.step && { step: sections.step }),
    summary: sections.summary.replace(/\*+/g, '').replace(/^["«]|["»]$/g, '').trim().slice(0, 120),
  };
}
