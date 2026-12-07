import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiBusyError, AiKeyError, FirstChunkTimeoutError } from './ai.errors';
import type { InterpretRequest, OwnKey, ServedBy } from './ai.types';
import { mockInterpretation } from './mock-interpretation';
import { buildUserPrompt, systemPrompt } from './prompt';
import { AnthropicAdapter } from './providers/anthropic.adapter';
import { GeminiAdapter } from './providers/gemini.adapter';
import { OpenAiAdapter } from './providers/openai.adapter';
import type { AiProviderAdapter, ProviderId } from './providers/provider-adapter';
import { errorDetail, retryAfterMs } from './providers/provider-errors';

const BACKOFF_MS = [1000, 2500];
/** Longest we wait on a per-minute rate limit of the user's own key before giving up. */
const MAX_RATELIMIT_WAIT_MS = 12_000;
const FIRST_CHUNK_TIMEOUT_MS = 20_000;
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

  backoffMs = BACKOFF_MS;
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

  /** Yields text chunks of the interpretation as they arrive. */
  async *interpret(req: InterpretRequest, own?: OwnKey, served: ServedBy = {}): AsyncGenerator<string> {
    const lang = req.lang ?? 'uk';
    const prompt = buildUserPrompt(req.question, req.spreadType, req.cards, req.user, lang, req.context);
    const system = systemPrompt(lang);

    if (own) {
      yield* this.run(this.adapters[own.provider], own.apiKey, [own.model], system, prompt, served, true);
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
    yield* this.run(this.adapters.GEMINI, this.appKey, this.appModels, system, prompt, served, false);
  }

  /**
   * Tries models in order. Before the first chunk reaches the client:
   * - 5xx/overload → retry the same model with backoff;
   * - 429/quota, 404, or no first chunk in time → next model (own key: rate limits wait and retry);
   * - 400 on an adapter that can disable thinking (Gemini) → retry once without it.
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
  ): AsyncGenerator<string> {
    let lastError: unknown;
    let busy = false;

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
          return;
        } catch (e) {
          clearTimeout(timer);
          if (started) throw e; // text already reached the client — can't restart cleanly
          lastError = e;
          if (timedOut || e instanceof FirstChunkTimeoutError) {
            busy = true;
            this.log.warn(`${model}: no response in ${this.firstChunkTimeoutMs / 1000}s, moving on`);
            break;
          }
          const kind = adapter.classify(e);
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
          break; // next model
        }
      }
    }
    if (busy) throw new AiBusyError('All models are busy');
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }
}
