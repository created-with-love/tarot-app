import OpenAI from 'openai';
import { versionOf } from './model-version';
import type { AiErrorKind, AiProviderAdapter, StreamArgs } from './provider-adapter';
import { classifyByStatus } from './provider-errors';

/** Chat models only — skip audio, realtime, image, embedding, moderation, etc. */
const isChatModel = (id: string) =>
  /^(gpt-|chatgpt-|o\d)/.test(id) &&
  !/audio|realtime|transcribe|tts|image|embedding|moderation|search|instruct|codex|computer|dall-e|whisper/.test(id) &&
  !/-\d{4}-\d{2}-\d{2}$/.test(id); // dated snapshots duplicate their alias

export class OpenAiAdapter implements AiProviderAdapter {
  readonly id = 'OPENAI' as const;
  readonly label = 'OpenAI (ChatGPT)';
  readonly canDisableThinking = false;

  private client(apiKey: string) {
    // SDK retries are disabled: AiService owns retry policy.
    return new OpenAI({ apiKey, maxRetries: 0, timeout: 120_000 });
  }

  async *stream({ apiKey, model, system, prompt, signal }: StreamArgs): AsyncGenerator<string> {
    const stream = await this.client(apiKey).chat.completions.create(
      {
        model,
        stream: true,
        max_completion_tokens: 6144,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
      },
      { signal },
    );
    for await (const chunk of stream) {
      const text = chunk.choices[0]?.delta?.content;
      if (text) yield text;
    }
  }

  async listModels(apiKey: string): Promise<string[]> {
    const ids: string[] = [];
    for await (const m of this.client(apiKey).models.list()) {
      if (isChatModel(m.id)) ids.push(m.id);
    }
    // Newest family first; within it, the full model before mini/nano.
    const small = (id: string) => (/nano/.test(id) ? 2 : /mini/.test(id) ? 1 : 0);
    return ids.sort((a, b) => versionOf(b) - versionOf(a) || small(a) - small(b) || a.localeCompare(b));
  }

  classify(err: unknown): AiErrorKind {
    // OpenAI uses 429 both for "too many requests" and for "no credit left" (code insufficient_quota).
    const code = (err as { code?: unknown } | null)?.code;
    if (code === 'insufficient_quota' || code === 'billing_hard_limit_reached') return 'quota';
    return classifyByStatus(err);
  }
}
