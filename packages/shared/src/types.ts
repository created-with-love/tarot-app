import type { Lang } from './lang';
import type { SpreadType } from './spreads';

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  birthDate: string | null;
  birthTime: string | null;
  zodiacSign: string | null;
  /** GUEST: a visitor trying one reading without an account. */
  role: 'USER' | 'ADMIN' | 'GUEST';
  onboarded: boolean;
}

export interface DrawnCard {
  cardId: string;
  position: number;
  reversed: boolean;
}

export interface Interpretation {
  cards: { position: number; short: string }[];
  answer: string;
}

export interface ReadingDto {
  id: string;
  question: string;
  spreadType: SpreadType;
  status: 'pending' | 'done' | 'failed';
  summary: string | null;
  interpretation: Interpretation | null;
  cards: DrawnCard[];
  createdAt: string;
  /** Public id when the owner shared the reading. */
  shareId: string | null;
  /** Language the interpretation is written in. */
  lang: Lang;
  /** Set on a follow-up question: the reading it clarifies. */
  parentId: string | null;
  /** Follow-up questions to this reading, oldest first (only on GET of a root reading). */
  followUps?: ReadingDto[];
}

/** What anyone with the link sees — nothing about the owner. */
export interface SharedReadingDto {
  lang: Lang;
  question: string;
  spreadType: SpreadType;
  summary: string | null;
  interpretation: Interpretation;
  cards: DrawnCard[];
  createdAt: string;
}

export interface ReadingListItem {
  id: string;
  question: string;
  summary: string | null;
  spreadType: SpreadType;
  createdAt: string;
}

/** Server-sent events emitted by POST /api/readings/:id/stream */
export type ReadingStreamEvent =
  | { type: 'delta'; text: string }
  /** The model broke off mid-text and generation starts over: drop the text received so far. */
  | { type: 'reset' }
  | { type: 'done'; reading: ReadingDto }
  | { type: 'error'; message: string };

export type AiProviderId = 'GEMINI' | 'OPENAI' | 'ANTHROPIC';

export interface AuthConfig {
  registration: 'open' | 'invite';
  googleClientId: string | null;
  turnstileSiteKey: string | null;
  /** Whether visitors can try one reading without an account. */
  guest: boolean;
}

export interface Usage {
  used: number;
  limit: number;
  ownKey: { provider: AiProviderId; model: string } | null;
}

export interface KeysState {
  /** false when the server can't store keys (no encryption secret). */
  enabled: boolean;
  active: AiProviderId | null;
  keys: { provider: AiProviderId; last4: string; model: string; updatedAt: string }[];
}
