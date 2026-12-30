import type { DrawnCard, Horizon, Lang, SpreadType } from '@tarot/shared';
import type { FollowUpContext } from './prompt';
import type { PromptUser } from './prompt-user';
import type { ProviderId } from './providers/provider-adapter';

export interface InterpretRequest {
  question: string;
  spreadType: SpreadType;
  cards: DrawnCard[];
  horizon: Horizon;
  /** When the reading was made. */
  at: Date;
  user: PromptUser;
  lang?: Lang;
  /** For a follow-up question: the reading it builds on. */
  context?: FollowUpContext;
}

/** The user's own provider key (decrypted) and chosen model. */
export interface OwnKey {
  provider: ProviderId;
  apiKey: string;
  model: string;
}

/** Filled in by AiService.interpret(): which provider/model actually produced the text. */
export interface ServedBy {
  provider?: ProviderId;
  model?: string;
}
