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

/**
 * A reading was made for the user's own key, but that key is gone (removed, or it can no longer be decrypted)
 * by the time it is generated. It must not fall back to the shared key: that would bypass the free daily limit.
 */
export class OwnKeyMissingError extends Error {
  override readonly name = 'OwnKeyMissingError';

  constructor() {
    super('Own-key reading, but the user has no usable own key');
  }
}

/** Internal: the model accepted the request but sent no text in time. */
export class FirstChunkTimeoutError extends Error {
  override readonly name = 'FirstChunkTimeoutError';
}
