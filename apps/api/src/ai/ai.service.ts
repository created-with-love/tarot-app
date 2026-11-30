import { Global, Injectable, Logger, Module } from '@nestjs/common';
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

const RETRYABLE = new Set([429, 500, 503, 504]);
const BACKOFF_MS = [1000, 2000, 4000];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const statusOf = (e: unknown) => (e && typeof e === 'object' && 'status' in e ? Number(e.status) : 0);

@Injectable()
export class AiService {
  private readonly log = new Logger(AiService.name);
  private readonly client: GoogleGenAI | null;
  /** Primary model first, then fallbacks tried when it is unavailable. */
  private readonly models: string[];
  /** Pause before each retry (overridable in tests). */
  backoffMs = BACKOFF_MS;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('GEMINI_API_KEY');
    this.client = apiKey ? new GoogleGenAI({ apiKey }) : null;
    const primary = config.get<string>('GEMINI_MODEL') || 'gemini-3.8-flash';
    const fallbacks = (config.get<string>('GEMINI_FALLBACK_MODELS') ?? 'gemini-flash-latest,gemini-flash-lite-latest')
      .split(',')
      .map((m) => m.trim())
      .filter((m) => m && m !== primary);
    this.models = [primary, ...fallbacks];
    if (!this.client) this.log.warn('GEMINI_API_KEY not set — using offline mock interpretations');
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
        try {
          const stream = await this.client.models.generateContentStream({
            model,
            contents,
            config: {
              systemInstruction: SYSTEM_PROMPT,
              temperature: 0.9,
              maxOutputTokens: 6144,
              // Minimal "thinking" keeps the first token fast and saves free-tier quota.
              ...(withThinking && { thinkingConfig: this.thinkingConfig(model) }),
            },
          });
          let finish: string | undefined;
          for await (const chunk of stream) {
            if (chunk.text) {
              started = true;
              yield chunk.text;
            }
            finish = chunk.candidates?.[0]?.finishReason ?? finish;
          }
          if (finish && finish !== 'STOP') this.log.warn(`Gemini finished with ${finish} (model ${model})`);
          if (model !== this.models[0]) this.log.warn(`Served by fallback model ${model}`);
          return;
        } catch (e) {
          if (started) throw e; // text already sent to the client — can't restart cleanly
          lastError = e;
          const status = statusOf(e);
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
