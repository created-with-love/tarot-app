import type { AiErrorKind, ProviderId } from './providers/provider-adapter';

/** Every model was overloaded, rate-limited or silent. Temporary: the user can try again later. */
export class AiBusyError extends Error {
  override readonly name = 'AiBusyError';
}

/** A problem with the user's own key that they have to fix (invalid key, no credit…). */
export class AiKeyError extends Error {
  override readonly name = 'AiKeyError';

  constructor(
    readonly kind: AiErrorKind,
    readonly provider: ProviderId,
    /** The provider's own explanation (redacted, short). */
    readonly detail = '',
  ) {
    super(`${provider} key error: ${kind}${detail ? ` — ${detail}` : ''}`);
  }
}

/** Internal: the model accepted the request but sent no text in time. */
export class FirstChunkTimeoutError extends Error {
  override readonly name = 'FirstChunkTimeoutError';
}
