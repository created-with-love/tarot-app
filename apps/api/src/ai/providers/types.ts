export type ProviderId = 'GEMINI' | 'OPENAI' | 'ANTHROPIC';

/** Provider-independent classification of an API failure. */
export type AiErrorKind =
  | 'auth' // invalid / revoked key, no permission
  | 'quota' // rate limit or exhausted credit/quota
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
}

export interface AiProviderAdapter {
  readonly id: ProviderId;
  readonly label: string;
  /** Yields text chunks. */
  stream(args: StreamArgs): AsyncGenerator<string>;
  /** Text models available to this key, best first. Throws on an invalid key. */
  listModels(apiKey: string): Promise<string[]>;
  classify(err: unknown): AiErrorKind;
}

export const statusOf = (e: unknown): number =>
  e && typeof e === 'object' && 'status' in e && typeof (e as { status: unknown }).status === 'number'
    ? (e as { status: number }).status
    : 0;

export function classifyByStatus(e: unknown): AiErrorKind {
  const s = statusOf(e);
  if (s === 401 || s === 403) return 'auth';
  if (s === 402 || s === 429) return 'quota';
  if (s === 404) return 'notfound';
  if (s === 400) return 'bad';
  if (s >= 500 || s === 408 || s === 529) return 'busy';
  return 'other';
}

/** Numeric version found in a model id, e.g. "gemini-3.8-flash" → 3.8, "gpt-6.1" → 6.1. */
export const versionOf = (id: string) => Number(/(\d+(?:[.-]\d+)?)/.exec(id)?.[1]?.replace('-', '.') ?? 0);
