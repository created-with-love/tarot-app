/** Mirrors the AiProvider enum in prisma/schema.prisma. */
export const AI_PROVIDERS = ['GEMINI', 'OPENAI', 'ANTHROPIC'] as const;
export type ProviderId = (typeof AI_PROVIDERS)[number];

/** Provider-independent classification of an API failure. */
export type AiErrorKind =
  | 'auth' // invalid / revoked key, no permission
  | 'quota' // exhausted credit / billing / daily quota — waiting a minute won't help
  | 'ratelimit' // too many requests per minute — temporary
  | 'busy' // overloaded / 5xx — temporary
  | 'notfound' // model doesn't exist for this key
  | 'bad' // request rejected (400) — e.g. unsupported parameter
  | 'other';

export interface StreamArgs {
  apiKey: string;
  model: string;
  system: string;
  prompt: string;
  signal: AbortSignal;
  /**
   * false = send the request without reasoning/thinking settings. Only adapters with
   * `canDisableThinking` act on it (a fallback when a model rejects those settings).
   */
  thinking?: boolean;
}

/** One AI vendor behind a common interface; AiService owns retries and fallbacks. */
export interface AiProviderAdapter {
  readonly id: ProviderId;
  readonly label: string;
  /** Whether a 400 is worth retrying with `thinking: false` (see StreamArgs.thinking). */
  readonly canDisableThinking: boolean;
  /** Yields text chunks. */
  stream(args: StreamArgs): AsyncGenerator<string>;
  /** Text models available to this key, best first. Throws on an invalid key. */
  listModels(apiKey: string): Promise<string[]>;
  classify(err: unknown): AiErrorKind;
}
