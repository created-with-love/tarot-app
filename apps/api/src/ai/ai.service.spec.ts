import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { AiBusyError, AiService } from './ai.service';

// @nestjs/config is ESM-only and Jest (CJS) can't load it; the service only needs .get().
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));

const req = { question: 'Що далі?', spreadType: 'ONE' as const, cards: [{ cardId: 'major-00', position: 0, reversed: false }], user: {} };
const apiError = (status: number) => Object.assign(new Error(`status ${status}`), { status });
async function* chunks(...texts: string[]) {
  for (const text of texts) yield { text, candidates: [{ finishReason: 'STOP' }] };
}

function makeService(behaviour: (model: string, call: number) => unknown, env: Record<string, string> = {}) {
  const vars: Record<string, string> = { GEMINI_API_KEY: 'test', GEMINI_MODEL: 'primary', GEMINI_FALLBACK_MODELS: 'backup', ...env };
  const config = { get: (k: string) => vars[k] } as unknown as ConfigService;
  const svc = new AiService(config);
  svc.backoffMs = [1, 1, 1];
  svc.firstChunkTimeoutMs = 50;
  const calls: { model: string; thinking: boolean }[] = [];
  (svc as unknown as { client: unknown }).client = {
    models: {
      generateContentStream: async (p: { model: string; config: { thinkingConfig?: unknown } }) => {
        calls.push({ model: p.model, thinking: !!p.config.thinkingConfig });
        const r = behaviour(p.model, calls.length);
        if (r instanceof Error) throw r;
        return r;
      },
    },
  };
  return { svc, calls };
}

const collect = async (g: AsyncGenerator<string>) => {
  let out = '';
  for await (const t of g) out += t;
  return out;
};

describe('AiService retries', () => {
  beforeAll(() => jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined));

  it('retries a busy model and succeeds', async () => {
    const { svc, calls } = makeService((_, n) => (n <= 2 ? apiError(503) : chunks('ok')));
    expect(await collect(svc.interpret(req))).toBe('ok');
    expect(calls.map((c) => c.model)).toEqual(['primary', 'primary', 'primary']);
  });

  it('falls back to the next model when the primary is gone (404)', async () => {
    const { svc, calls } = makeService((m) => (m === 'primary' ? apiError(404) : chunks('from backup')));
    expect(await collect(svc.interpret(req))).toBe('from backup');
    expect(calls.map((c) => c.model)).toEqual(['primary', 'backup']);
  });

  it('falls back after exhausting retries on a busy model', async () => {
    const { svc, calls } = makeService((m) => (m === 'primary' ? apiError(503) : chunks('b')));
    expect(await collect(svc.interpret(req))).toBe('b');
    expect(calls.filter((c) => c.model === 'primary')).toHaveLength(4);
  });

  it('throws AiBusyError when every model stays busy', async () => {
    const { svc } = makeService(() => apiError(503));
    await expect(collect(svc.interpret(req))).rejects.toBeInstanceOf(AiBusyError);
  });

  it('retries once without thinkingConfig on 400', async () => {
    const { svc, calls } = makeService((_, n) => (n === 1 ? apiError(400) : chunks('x')));
    expect(await collect(svc.interpret(req))).toBe('x');
    expect(calls.map((c) => c.thinking)).toEqual([true, false]);
  });

  it('discovers fallback models from the API when none are configured', async () => {
    const { svc, calls } = makeService((m) => (m === 'primary' ? apiError(503) : chunks('d')), {
      GEMINI_FALLBACK_MODELS: '',
    });
    const listed = [
      { name: 'models/gemini-2.0-flash', supportedActions: ['generateContent'] },
      { name: 'models/gemini-3.8-flash-lite', supportedActions: ['generateContent'] },
      { name: 'models/gemini-3.8-flash-image', supportedActions: ['generateContent'] },
      { name: 'models/gemini-3.5-flash', supportedActions: ['generateContent'] },
      { name: 'models/gemini-3.9-flash-preview', supportedActions: ['generateContent'] },
      { name: 'models/text-embedding-004', supportedActions: ['embedContent'] },
    ];
    (svc as unknown as { client: { models: { list: unknown } } }).client.models.list = async () =>
      (async function* () {
        yield* listed;
      })();
    await svc.discoverFallbacks(3);
    expect(await collect(svc.interpret(req))).toBe('d');
    expect((svc as unknown as { models: string[] }).models).toEqual([
      'primary',
      'gemini-3.9-flash-preview',
      'gemini-3.8-flash-lite',
      'gemini-3.5-flash',
    ]);
    expect(calls.at(-1)!.model).toBe('gemini-3.9-flash-preview');
  });

  it('skips a model with exhausted quota (429) without retrying it', async () => {
    const { svc, calls } = makeService((m) => (m === 'primary' ? apiError(429) : chunks('q')));
    expect(await collect(svc.interpret(req))).toBe('q');
    expect(calls.map((c) => c.model)).toEqual(['primary', 'backup']);
  });

  it('moves on when a model sends nothing before the timeout', async () => {
    async function* silent() {
      await new Promise((r) => setTimeout(r, 200));
      yield { text: 'too late', candidates: [] };
    }
    const { svc, calls } = makeService((m) => (m === 'primary' ? silent() : chunks('fast')));
    expect(await collect(svc.interpret(req))).toBe('fast');
    expect(calls.map((c) => c.model)).toEqual(['primary', 'backup']);
  });

  it('does not time out once text is streaming', async () => {
    async function* slowButStarted() {
      yield { text: 'a', candidates: [] };
      await new Promise((r) => setTimeout(r, 120));
      yield { text: 'b', candidates: [{ finishReason: 'STOP' }] };
    }
    const { svc } = makeService(() => slowButStarted());
    expect(await collect(svc.interpret(req))).toBe('ab');
  });

  it('does not retry after text has started streaming', async () => {
    async function* broken() {
      yield { text: 'part', candidates: [] };
      throw apiError(503);
    }
    const { svc, calls } = makeService(() => broken());
    await expect(collect(svc.interpret(req))).rejects.toThrow('status 503');
    expect(calls).toHaveLength(1);
  });
});
