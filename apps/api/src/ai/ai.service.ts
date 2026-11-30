import { Global, Injectable, Logger, Module, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI, ThinkingLevel, type ThinkingConfig } from '@google/genai';
import { ANSWER_TAG, getCard, SUMMARY_TAG, type DrawnCard, type SpreadType } from '@tarot/shared';
import { buildUserPrompt, PromptUser, SYSTEM_PROMPT } from './prompt';

export interface InterpretRequest {
  question: string;
  spreadType: SpreadType;
  cards: DrawnCard[];
  user: PromptUser;
}

/** All models failed because the provider is overloaded / rate-limited. */
export class AiBusyError extends Error {}

/** Temporary overload: worth retrying the same model. */
const RETRYABLE = new Set([500, 503, 504]);
/** Quota exhausted for this model (free tier): skip straight to the next model. */
const QUOTA = 429;
const BACKOFF_MS = [1000, 2500];
/** If a model hasn't sent its first chunk by then, give up on it and try the next. */
const FIRST_CHUNK_TIMEOUT_MS = 20_000;

class FirstChunkTimeout extends Error {}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const statusOf = (e: unknown) => (e && typeof e === 'object' && 'status' in e ? Number(e.status) : 0);

@Injectable()
export class AiService implements OnModuleInit {
  private readonly log = new Logger(AiService.name);
  private readonly client: GoogleGenAI | null;
  /** Primary model first, then fallbacks tried when it is unavailable. */
  private models: string[];
  private readonly explicitFallbacks: boolean;
  /** Pause before each retry (overridable in tests). */
  backoffMs = BACKOFF_MS;
  firstChunkTimeoutMs = FIRST_CHUNK_TIMEOUT_MS;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('GEMINI_API_KEY');
    this.client = apiKey ? new GoogleGenAI({ apiKey }) : null;
    const primary = config.get<string>('GEMINI_MODEL') || 'gemini-3.8-flash';
    const fromEnv = config.get<string>('GEMINI_FALLBACK_MODELS')?.trim();
    this.explicitFallbacks = !!fromEnv;
    const fallbacks = (fromEnv ?? '')
      .split(',')
      .map((m) => m.trim())
      .filter((m) => m && m !== primary);
    this.models = [primary, ...fallbacks];
    if (!this.client) this.log.warn('GEMINI_API_KEY not set — using offline mock interpretations');
  }

  /**
   * Without GEMINI_FALLBACK_MODELS, ask Google which models this API key can use
   * and pick the newest text "flash" models as fallbacks. Runs in the background.
   */
  onModuleInit() {
    if (this.client && !this.explicitFallbacks) void this.discoverFallbacks();
  }

  async discoverFallbacks(limit = 3) {
    try {
      const names: string[] = [];
      for await (const m of await this.client!.models.list()) {
        const name = m.name?.replace(/^models\//, '') ?? '';
        if (!name.startsWith('gemini-') || !name.includes('flash')) continue;
        if (!m.supportedActions?.includes('generateContent')) continue;
        if (/image|tts|audio|live|native|embedding|thinking-exp/.test(name)) continue;
        names.push(name);
      }
      const version = (n: string) => Number(/gemini-(\d+(?:\.\d+)?)/.exec(n)?.[1] ?? 0);
      const primary = this.models[0];
      const picked = names
        .filter((n) => n !== primary)
        // newest version first; stable before preview; full flash before lite
        .sort(
          (a, b) =>
            version(b) - version(a) ||
            Number(a.includes('preview')) - Number(b.includes('preview')) ||
            Number(a.includes('lite')) - Number(b.includes('lite')) ||
            a.localeCompare(b),
        )
        .slice(0, limit);
      this.models = [primary, ...picked];
      this.log.log(`Gemini flash models for this key: ${names.join(', ') || 'none'}`);
      this.log.log(`Gemini model order: ${this.models.join(' → ')}`);
    } catch (e) {
      this.log.warn(`Could not list Gemini models: ${e instanceof Error ? e.message.slice(0, 200) : e}`);
    }
  }

  /**
   * Yields text chunks of the interpretation as they arrive.
   * Before the first chunk, transient errors (overload, rate limit) are retried
   * with backoff, then the next fallback model is tried.
   */
  async *interpret(req: InterpretRequest): AsyncGenerator<string> {
    if (!this.client) {
      yield* this.mock(req);
      return;
    }
    const contents = buildUserPrompt(req.question, req.spreadType, req.cards, req.user);
    let lastError: unknown;
    let busy = false;

    for (const model of this.models) {
      let withThinking = true;
      for (let attempt = 0; attempt <= this.backoffMs.length; attempt++) {
        let started = false;
        // Abort only while waiting for the first chunk; a long answer that is
        // already streaming must not be cut off.
        const abort = new AbortController();
        let timedOut = false;
        const timer = setTimeout(() => {
          timedOut = true;
          abort.abort();
        }, this.firstChunkTimeoutMs);
        try {
          const stream = await this.client.models.generateContentStream({
            model,
            contents,
            config: {
              systemInstruction: SYSTEM_PROMPT,
              temperature: 0.9,
              maxOutputTokens: 6144,
              abortSignal: abort.signal,
              // Low "thinking" keeps the first token fast and saves free-tier quota.
              ...(withThinking && { thinkingConfig: this.thinkingConfig(model) }),
            },
          });
          let finish: string | undefined;
          for await (const chunk of stream) {
            if (timedOut) throw new FirstChunkTimeout();
            if (chunk.text) {
              if (!started) clearTimeout(timer);
              started = true;
              yield chunk.text;
            }
            finish = chunk.candidates?.[0]?.finishReason ?? finish;
          }
          if (finish && finish !== 'STOP') this.log.warn(`Gemini finished with ${finish} (model ${model})`);
          if (model !== this.models[0]) this.log.warn(`Served by fallback model ${model}`);
          return;
        } catch (e) {
          clearTimeout(timer);
          if (started) throw e; // text already sent to the client — can't restart cleanly
          lastError = e;
          if (timedOut || e instanceof FirstChunkTimeout) {
            busy = true;
            this.log.warn(`${model}: no response in ${this.firstChunkTimeoutMs / 1000}s, trying next model`);
            break;
          }
          const status = statusOf(e);
          if (status === QUOTA) {
            busy = true;
            this.log.warn(`${model}: quota exhausted (429), trying next model`);
            break;
          }
          const msg = e instanceof Error ? e.message.slice(0, 200) : String(e);
          if (status === 400 && withThinking) {
            // Some models reject the thinking config — retry once without it.
            this.log.warn(`${model}: 400, retrying without thinkingConfig (${msg})`);
            withThinking = false;
            attempt--;
            continue;
          }
          if (RETRYABLE.has(status) && attempt < this.backoffMs.length) {
            busy = true;
            this.log.warn(`${model}: ${status}, retry ${attempt + 1}/${this.backoffMs.length}`);
            await sleep(this.backoffMs[attempt]);
            continue;
          }
          if (RETRYABLE.has(status)) busy = true;
          this.log.warn(`${model} failed with ${status || 'error'}: ${msg}`);
          break; // 404 / exhausted retries → next model
        }
      }
    }
    if (busy) throw new AiBusyError('All Gemini models are busy');
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  /**
   * Gemini 2.x takes a token budget; Gemini 3+ takes a thinking level instead.
   * LOW, not MINIMAL: gemini-3.8-flash rejects MINIMAL with a 400.
   */
  private thinkingConfig(model: string): ThinkingConfig {
    return /^gemini-2\./.test(model)
      ? { thinkingBudget: 0 }
      : { thinkingLevel: ThinkingLevel.LOW };
  }

  /** Offline fallback so the app is fully usable in development without a key. */
  private async *mock(req: InterpretRequest): AsyncGenerator<string> {
    const parts: string[] = [];
    for (const d of req.cards) {
      const c = getCard(d.cardId)!;
      parts.push(
        `[${d.position + 1}]\n${c.name}${d.reversed ? ' у перевернутому положенні' : ''} говорить про ${
          d.reversed ? c.reversed : c.upright
        }.`,
      );
    }
    parts.push(
      `${ANSWER_TAG}\nКарти радять поглянути на ваше питання «${req.question}» спокійно і чесно. ` +
        'Це тестове тлумачення: додайте GEMINI_API_KEY, щоб отримати справжню відповідь.',
      `${SUMMARY_TAG}\n${req.question.slice(0, 40)}`,
    );
    for (const word of parts.join('\n').split(/(?<=\s)/)) {
      await new Promise((r) => setTimeout(r, 15));
      yield word;
    }
  }
}

@Global()
@Module({ providers: [AiService], exports: [AiService] })
export class AiModule {}
