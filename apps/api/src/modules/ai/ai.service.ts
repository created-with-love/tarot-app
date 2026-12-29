import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiBusyError, AiKeyError, FirstChunkTimeoutError } from './ai.errors';
import type { InterpretRequest, OwnKey, ServedBy } from './ai.types';
import { mockInterpretation } from './mock-interpretation';
import { buildUserPrompt, systemPrompt } from './prompt';
import { AnthropicAdapter } from './providers/anthropic.adapter';
import { GeminiAdapter } from './providers/gemini.adapter';
import { OpenAiAdapter } from './providers/openai.adapter';
import type { AiErrorKind, AiProviderAdapter, ProviderId } from './providers/provider-adapter';
import { errorDetail, retryAfterMs } from './providers/provider-errors';

const BACKOFF_MS = [1000, 2500];
/** Longest we wait on a per-minute rate limit of the user's own key before giving up. */
const MAX_RATELIMIT_WAIT_MS = 12_000;
const FIRST_CHUNK_TIMEOUT_MS = 20_000;
/** How many times one interpretation may be restarted after a model broke off mid-text. */
const MAX_RESTARTS = 2;
/**
 * How long a shared-key model that just failed is moved to the end of the model order.
 * Without it, while a model is overloaded every reading first waits through its retries.
 */
const COOLDOWN_MS: Partial<Record<AiErrorKind | 'timeout', number>> = {
  busy: 60_000,
  timeout: 60_000,
  ratelimit: 60_000,
  quota: 15 * 60_000,
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const short = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);

@Injectable()
export class AiService implements OnModuleInit {
  private readonly log = new Logger(AiService.name);
  readonly adapters: Record<ProviderId, AiProviderAdapter> = {
    GEMINI: new GeminiAdapter(),
    OPENAI: new OpenAiAdapter(),
    ANTHROPIC: new AnthropicAdapter(),
  };
  /** The app's shared Gemini key (free tier). */
  private readonly appKey: string | undefined;
  /** Model order for the shared key: primary first, then fallbacks. */
  private appModels: string[];
  private readonly explicitModels: boolean;
  private discovery: Promise<void> | null = null;
  /** Shared-key model → until when it goes last in the order (see COOLDOWN_MS). */
  private readonly cooldownUntil = new Map<string, number>();

  backoffMs = BACKOFF_MS;
  maxRestarts = MAX_RESTARTS;
  maxRateLimitWaitMs = MAX_RATELIMIT_WAIT_MS;
  firstChunkTimeoutMs = FIRST_CHUNK_TIMEOUT_MS;

  constructor(config: ConfigService) {
    this.appKey = config.get<string>('GEMINI_API_KEY') || undefined;
    const primary = config.get<string>('GEMINI_MODEL')?.trim();
    const fallbacks = (config.get<string>('GEMINI_FALLBACK_MODELS') ?? '')
      .split(',')
      .map((m) => m.trim())
      .filter((m) => m && m !== primary);
    this.appModels = primary ? [primary, ...fallbacks] : fallbacks;
    this.explicitModels = !!primary && fallbacks.length > 0;
    if (!this.appKey) this.log.warn('GEMINI_API_KEY not set — using offline mock interpretations');
  }

  get hasAppKey() {
    return !!this.appKey;
  }

  onModuleInit() {
    if (this.appKey && !this.explicitModels) void this.discoverAppModels();
  }

  /**
   * Fill in the shared key's model order from the models it can use.
   * Flash-Lite comes first: on the free tier it allows far more requests per day
   * than Flash (≈500 vs ≈20), which is what a public site needs.
   */
  discoverAppModels(limit = 4) {
    this.discovery ??= (async () => {
      try {
        const gemini = this.adapters.GEMINI as GeminiAdapter;
        const names = await gemini.listModels(this.appKey!, true);
        const primary = this.appModels[0];
        const rest = names.filter((n) => n !== primary);
        this.appModels = [...(primary ? [primary] : []), ...rest].slice(0, limit + (primary ? 1 : 0));
        this.log.log(`Gemini flash models for this key: ${names.join(', ') || 'none'}`);
        this.log.log(`Gemini model order: ${this.appModels.join(' → ')}`);
      } catch (e) {
        this.discovery = null; // try again on the next request
        this.log.warn(`Could not list Gemini models: ${short(e)}`);
      }
    })();
    return this.discovery;
  }

  /** Lists a key's models — used to validate a key before saving it. */
  listModels(provider: ProviderId, apiKey: string) {
    return this.adapters[provider].listModels(apiKey);
  }

  classify(provider: ProviderId, err: unknown) {
    return this.adapters[provider].classify(err);
  }

  /**
   * Yields text chunks of the interpretation as they arrive.
   * @param onRestart Called when a model broke off mid-text and the interpretation starts over
   *   (on a retry or the next model): the caller must drop the text it has so far.
   *   Without it a mid-text failure is final.
   */
  async *interpret(
    req: InterpretRequest,
    own?: OwnKey,
    served: ServedBy = {},
    onRestart?: () => void,
  ): AsyncGenerator<string> {
    const lang = req.lang ?? 'uk';
    const prompt = buildUserPrompt(req.question, req.spreadType, req.cards, req.user, lang, req.context);
    const system = systemPrompt(lang, req.spreadType);

    if (own) {
      yield* this.run(this.adapters[own.provider], own.apiKey, [own.model], system, prompt, served, true, onRestart);
      return;
    }
    if (!this.appKey) {
      served.provider = 'GEMINI';
      served.model = 'mock';
      yield* mockInterpretation(req);
      return;
    }
    // Wait for discovery even if it was started at boot and is still running.
    if (!this.explicitModels) await (this.discovery ?? this.discoverAppModels());
    if (!this.appModels.length) throw new Error('No Gemini models available for the app key');
    const models = this.byHealth(this.appModels);
    yield* this.run(this.adapters.GEMINI, this.appKey, models, system, prompt, served, false, onRestart);
  }

  /** Models in their configured order, but those cooling down after a failure go last (oldest first). */
  private byHealth(models: string[]) {
    const now = Date.now();
    const until = (m: string) => this.cooldownUntil.get(m) ?? 0;
    const healthy = models.filter((m) => until(m) <= now);
    const cooling = models.filter((m) => until(m) > now).sort((a, b) => until(a) - until(b));
    return [...healthy, ...cooling];
  }

  private coolDown(model: string, kind: AiErrorKind | 'timeout') {
    const ms = COOLDOWN_MS[kind];
    if (!ms) return;
    this.cooldownUntil.set(model, Date.now() + ms);
    this.log.warn(`${model}: moved to the end of the model order for ${ms / 1000}s (${kind})`);
  }

  /** The error to report when a model broke off mid-text and won't be restarted. */
  private midStreamError(e: unknown, kind: AiErrorKind, adapter: AiProviderAdapter, ownKey: boolean) {
    if (ownKey && (kind === 'auth' || kind === 'quota' || kind === 'notfound' || kind === 'ratelimit')) {
      return new AiKeyError(kind, adapter.id, errorDetail(e));
    }
    if (kind === 'busy' || kind === 'ratelimit' || kind === 'quota') {
      return new AiBusyError(`Model broke off mid-text: ${errorDetail(e)}`, { cause: e });
    }
    return e;
  }

  /**
   * Tries models in order. Before the first chunk reaches the client:
   * - 5xx/overload → retry the same model with backoff;
   * - 429/quota, 404, or no first chunk in time → next model (own key: rate limits wait and retry);
   * - 400 on an adapter that can disable thinking (Gemini) → retry once without it.
   * After text has reached the client, a temporary failure (overload, rate limit, shared-key quota)
   * restarts the interpretation via `onRestart` and the rules above, at most `maxRestarts` times.
   * Shared-key models that fail temporarily cool down (see COOLDOWN_MS).
   * For the user's own key, auth/quota/model problems are reported as AiKeyError.
   */
  private async *run(
    adapter: AiProviderAdapter,
    apiKey: string,
    models: string[],
    system: string,
    prompt: string,
    served: ServedBy,
    ownKey: boolean,
    onRestart?: () => void,
  ): AsyncGenerator<string> {
    let lastError: unknown;
    let busy = false;
    let restarts = 0;

    for (const model of models) {
      let withThinking = true;
      for (let attempt = 0; attempt <= this.backoffMs.length; attempt++) {
        let started = false;
        const abort = new AbortController();
        let timedOut = false;
        const timer = setTimeout(() => {
          timedOut = true;
          abort.abort();
        }, this.firstChunkTimeoutMs);
        try {
          const stream = adapter.stream({
            apiKey,
            model,
            system,
            prompt,
            signal: abort.signal,
            thinking: withThinking,
          });
          for await (const text of stream) {
            if (timedOut) throw new FirstChunkTimeoutError();
            if (!started) {
              clearTimeout(timer);
              started = true;
              served.provider = adapter.id;
              served.model = model;
            }
            yield text;
          }
          if (!started) throw new Error(`${model} returned an empty response`);
          if (model !== models[0]) this.log.warn(`Served by fallback model ${model}`);
          this.cooldownUntil.delete(model);
          return;
        } catch (e) {
          clearTimeout(timer);
          lastError = e;
          if (timedOut || e instanceof FirstChunkTimeoutError) {
            busy = true;
            this.log.warn(`${model}: no response in ${this.firstChunkTimeoutMs / 1000}s, moving on`);
            if (!ownKey) this.coolDown(model, 'timeout');
            break;
          }
          const kind = adapter.classify(e);
          if (started) {
            // Text already reached the client. Starting over is only worth it for a temporary failure,
            // and only if the caller can wipe what it has shown.
            const temporary = kind === 'busy' || kind === 'ratelimit' || (!ownKey && kind === 'quota');
            if (!temporary || !onRestart || restarts >= this.maxRestarts) {
              if (!ownKey && temporary) this.coolDown(model, kind);
              throw this.midStreamError(e, kind, adapter, ownKey);
            }
            restarts++;
            this.log.warn(`${model}: broke off mid-text (${kind}), restart ${restarts}/${this.maxRestarts}`);
            onRestart();
          }
          if (ownKey && kind === 'ratelimit' && attempt < this.backoffMs.length) {
            // A per-minute limit on the user's own key: wait as long as the provider asks, then retry.
            const wait = Math.min(retryAfterMs(e) ?? this.backoffMs[attempt] * 2, this.maxRateLimitWaitMs);
            this.log.warn(`${model}: rate-limited, retry ${attempt + 1} in ${wait} ms (${errorDetail(e)})`);
            await sleep(wait);
            continue;
          }
          if (ownKey && (kind === 'auth' || kind === 'quota' || kind === 'notfound' || kind === 'ratelimit')) {
            throw new AiKeyError(kind, adapter.id, errorDetail(e));
          }
          if (kind === 'bad' && adapter.canDisableThinking && withThinking) {
            this.log.warn(`${model}: 400, retrying without thinking settings (${short(e)})`);
            withThinking = false;
            attempt--;
            continue;
          }
          if (kind === 'busy' && attempt < this.backoffMs.length) {
            busy = true;
            this.log.warn(`${model}: busy, retry ${attempt + 1}/${this.backoffMs.length}`);
            await sleep(this.backoffMs[attempt]);
            continue;
          }
          if (kind === 'busy' || kind === 'quota' || kind === 'ratelimit') busy = true;
          this.log.warn(`${model} failed (${kind}): ${errorDetail(e)}`);
          if (!ownKey) this.coolDown(model, kind);
          break; // next model
        }
      }
    }
    if (busy) throw new AiBusyError('All models are busy');
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }
}
