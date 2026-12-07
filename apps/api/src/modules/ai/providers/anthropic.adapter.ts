import Anthropic from '@anthropic-ai/sdk';
import type { AiErrorKind, AiProviderAdapter, StreamArgs } from './provider-adapter';
import { classifyByStatus } from './provider-errors';

/** Default when the key can use it (see the Claude API reference). */
export const DEFAULT_CLAUDE_MODEL = 'claude-opus-5-5';

export class AnthropicAdapter implements AiProviderAdapter {
  readonly id = 'ANTHROPIC' as const;
  readonly label = 'Anthropic Claude';
  readonly canDisableThinking = false;

  private client(apiKey: string) {
    // SDK retries are disabled: AiService owns retry policy.
    return new Anthropic({ apiKey, maxRetries: 0 });
  }

  async *stream({ apiKey, model, system, prompt, signal }: StreamArgs): AsyncGenerator<string> {
    const stream = this.client(apiKey).messages.stream(
      {
        model,
        max_tokens: 64000,
        system,
        // Tarot readings are short creative answers: low effort keeps them quick.
        output_config: { effort: 'low' },
        messages: [{ role: 'user', content: prompt }],
      },
      { signal },
    );
    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        yield event.delta.text;
      }
    }
  }

  async listModels(apiKey: string): Promise<string[]> {
    const ids: string[] = [];
    for await (const m of this.client(apiKey).models.list()) ids.push(m.id);
    // Default model first, then the rest in the API's order (newest first).
    return [...ids.filter((id) => id === DEFAULT_CLAUDE_MODEL), ...ids.filter((id) => id !== DEFAULT_CLAUDE_MODEL)];
  }

  classify(err: unknown): AiErrorKind {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return 'auth';
    if (err instanceof Anthropic.RateLimitError) return 'ratelimit';
    if (err instanceof Anthropic.NotFoundError) return 'notfound';
    // An empty balance comes back as 400 "Your credit balance is too low…".
    if (err instanceof Anthropic.BadRequestError) return /credit balance/i.test(err.message) ? 'quota' : 'bad';
    if (err instanceof Anthropic.APIConnectionError) return 'busy';
    return classifyByStatus(err);
  }
}
