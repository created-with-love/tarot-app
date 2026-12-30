import type { Horizon } from './horizons';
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
  /** How the cards work together. Only the five-card spread has it, and only readings made since it was added. */
  together?: string;
  answer: string;
  /** The person's own period: solar houses and planets. Only with a birth date, never on a shared page. */
  period?: string;
  /** One concrete thing to do. Missing in older readings. */
  step?: string;
}

export interface ReadingDto {
  id: string;
  question: string;
  spreadType: SpreadType;
  /** The stretch of time the reading is about. */
  horizon: Horizon;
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
