import { Logger } from '@nestjs/common';
import { FinishReason, GoogleGenAI, ThinkingLevel, type ThinkingConfig } from '@google/genai';
import { versionOf } from './model-version';
import type { AiErrorKind, AiProviderAdapter, StreamArgs } from './provider-adapter';
import { classifyByStatus, statusOf } from './provider-errors';

/** Gemini 2.x takes a token budget; Gemini 3+ takes a thinking level (3.8-flash rejects MINIMAL). */
export function geminiThinking(model: string): ThinkingConfig {
  return /^gemini-2\./.test(model) ? { thinkingBudget: 0 } : { thinkingLevel: ThinkingLevel.LOW };
}

const isTextFlash = (name: string) =>
  name.startsWith('gemini-') &&
  name.includes('flash') &&
  !/image|tts|audio|live|native|embedding|thinking-exp/.test(name);

/** Newest first; stable before preview. `preferLite` puts flash-lite before full flash. */
export function rankGemini(names: string[], preferLite: boolean) {
  const lite = (n: string) => Number(n.includes('lite'));
  return [...names].sort(
    (a, b) =>
      (preferLite ? lite(b) - lite(a) : lite(a) - lite(b)) ||
      versionOf(b) - versionOf(a) ||
      Number(a.includes('preview')) - Number(b.includes('preview')) ||
      a.localeCompare(b),
  );
}

export class GeminiAdapter implements AiProviderAdapter {
  readonly id = 'GEMINI' as const;
  readonly label = 'Google Gemini';
  /** Some models reject thinkingConfig with a 400; AiService then retries without it. */
  readonly canDisableThinking = true;
  private readonly log = new Logger(GeminiAdapter.name);
  /** SDK clients are reused per key; capped so a stream of distinct user keys can't grow it forever. */
  private readonly clients = new Map<string, GoogleGenAI>();

  private client(apiKey: string) {
    let c = this.clients.get(apiKey);
    if (!c) {
      c = new GoogleGenAI({ apiKey });
      if (this.clients.size > 200) this.clients.clear();
      this.clients.set(apiKey, c);
    }
    return c;
  }

  async *stream({ apiKey, model, system, prompt, signal, thinking = true }: StreamArgs): AsyncGenerator<string> {
    const stream = await this.client(apiKey).models.generateContentStream({
      model,
      contents: prompt,
      config: {
        systemInstruction: system,
        maxOutputTokens: 6144,
        abortSignal: signal,
        ...(thinking && { thinkingConfig: geminiThinking(model) }),
      },
    });
    let finishReason: FinishReason | undefined;
    for await (const chunk of stream) {
      finishReason = chunk.candidates?.[0]?.finishReason ?? finishReason;
      if (chunk.text) yield chunk.text;
    }
    // Thinking tokens count toward maxOutputTokens, so a long prompt can cut the visible text short.
    // The caller then sees a reply without its [ANSWER] section; this line says why.
    if (finishReason && finishReason !== FinishReason.STOP) {
      this.log.warn(`${model}: stopped early (finishReason ${finishReason})`);
    }
  }

  /** All text "flash" models this key can use (flash-lite first when preferLite). */
  async listModels(apiKey: string, preferLite = false): Promise<string[]> {
    const names: string[] = [];
    for await (const m of await this.client(apiKey).models.list()) {
      const name = m.name?.replace(/^models\//, '') ?? '';
      if (isTextFlash(name) && m.supportedActions?.includes('generateContent')) names.push(name);
    }
    return rankGemini(names, preferLite);
  }

  classify(err: unknown): AiErrorKind {
    // Google answers an invalid key with 400 API_KEY_INVALID rather than 401.
    const msg = err instanceof Error ? err.message : '';
    if (statusOf(err) === 400 && /API[_ ]KEY|api key not valid/i.test(msg)) return 'auth';
    if (statusOf(err) === 400 && /billing|FAILED_PRECONDITION/i.test(msg)) return 'quota';
    if (statusOf(err) === 429) {
      // "limit: 0" means this key's project has no quota at all for the model — typically a key
      // from a project without billing (free tier), even if billing is set up on another project.
      // A per-day quota won't recover within minutes either. Everything else is a per-minute limit.
      if (/limit:\s*0\b|PerDay|per day|daily/i.test(msg)) return 'quota';
      return 'ratelimit';
    }
    return classifyByStatus(err);
  }
}
