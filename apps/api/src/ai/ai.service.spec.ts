import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { AiBusyError, AiKeyError, AiService, type ServedBy } from './ai.service';
import { GeminiAdapter, rankGemini } from './providers/gemini';
import type { AiProviderAdapter, StreamArgs } from './providers/types';

// @nestjs/config is ESM-only and Jest (CJS) can't load it; the service only needs .get().
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));

const req = {
  question: 'Що далі?',
  spreadType: 'ONE' as const,
  cards: [{ cardId: 'major-00', position: 0, reversed: false }],
  user: {},
};
const apiError = (status: number) => Object.assign(new Error(`status ${status}`), { status });

type Behaviour = (model: string, call: number) => AsyncGenerator<string> | Error;
const chunks = async function* (...t: string[]) {
  yield* t;
};

/** A Gemini adapter whose network calls are replaced by `behaviour`. */
class FakeGemini extends GeminiAdapter {
  calls: { model: string; thinking: boolean }[] = [];
  listed: string[] = [];
  constructor(private behaviour: Behaviour) {
    super();
  }
  override async *stream(args: StreamArgs, withThinking = true): AsyncGenerator<string> {
    this.calls.push({ model: args.model, thinking: withThinking });
    const r = this.behaviour(args.model, this.calls.length);
    if (r instanceof Error) throw r;
    yield* r;
  }
  override async listModels(_key: string, preferLite = false) {
    return rankGemini(this.listed, preferLite);
  }
}

function makeService(behaviour: Behaviour, env: Record<string, string> = {}) {
  const vars: Record<string, string> = {
    GEMINI_API_KEY: 'app-key',
    GEMINI_MODEL: 'primary',
    GEMINI_FALLBACK_MODELS: 'backup',
    ...env,
  };
  const svc = new AiService({ get: (k: string) => vars[k] } as unknown as ConfigService);
  svc.backoffMs = [1, 1];
  svc.firstChunkTimeoutMs = 50;
  const gemini = new FakeGemini(behaviour);
  svc.adapters.GEMINI = gemini;
  return { svc, gemini };
}

const collect = async (g: AsyncGenerator<string>) => {
  let out = '';
  for await (const t of g) out += t;
  return out;
};

describe('AiService (app key)', () => {
  beforeAll(() => jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined));
  beforeAll(() => jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined));

  it('retries a busy model and succeeds', async () => {
    const { svc, gemini } = makeService((_, n) => (n <= 2 ? apiError(503) : chunks('ok')));
    expect(await collect(svc.interpret(req))).toBe('ok');
    expect(gemini.calls.map((c) => c.model)).toEqual(['primary', 'primary', 'primary']);
  });

  it('moves to the next model on 404', async () => {
    const { svc, gemini } = makeService((m) => (m === 'primary' ? apiError(404) : chunks('b')));
    expect(await collect(svc.interpret(req))).toBe('b');
    expect(gemini.calls.map((c) => c.model)).toEqual(['primary', 'backup']);
  });

  it('skips a model with exhausted quota (429) without retrying', async () => {
    const { svc, gemini } = makeService((m) => (m === 'primary' ? apiError(429) : chunks('q')));
    expect(await collect(svc.interpret(req))).toBe('q');
    expect(gemini.calls.map((c) => c.model)).toEqual(['primary', 'backup']);
  });

  it('falls back after exhausting retries on a busy model', async () => {
    const { svc, gemini } = makeService((m) => (m === 'primary' ? apiError(503) : chunks('b')));
    expect(await collect(svc.interpret(req))).toBe('b');
    expect(gemini.calls.filter((c) => c.model === 'primary')).toHaveLength(3);
  });

  it('throws AiBusyError when every model stays busy', async () => {
    const { svc } = makeService(() => apiError(503));
    await expect(collect(svc.interpret(req))).rejects.toBeInstanceOf(AiBusyError);
  });

  it('retries once without thinkingConfig on 400', async () => {
    const { svc, gemini } = makeService((_, n) => (n === 1 ? apiError(400) : chunks('x')));
    expect(await collect(svc.interpret(req))).toBe('x');
    expect(gemini.calls.map((c) => c.thinking)).toEqual([true, false]);
  });

  it('moves on when a model sends nothing before the timeout', async () => {
    const silent = async function* () {
      await new Promise((r) => setTimeout(r, 200));
      yield 'late';
    };
    const { svc, gemini } = makeService((m) => (m === 'primary' ? silent() : chunks('fast')));
    expect(await collect(svc.interpret(req))).toBe('fast');
    expect(gemini.calls.map((c) => c.model)).toEqual(['primary', 'backup']);
  });

  it('does not time out once text is streaming', async () => {
    const slow = async function* () {
      yield 'a';
      await new Promise((r) => setTimeout(r, 120));
      yield 'b';
    };
    const { svc } = makeService(() => slow());
    expect(await collect(svc.interpret(req))).toBe('ab');
  });

  it('does not retry after text has started streaming', async () => {
    const broken = async function* () {
      yield 'part';
      throw apiError(503);
    };
    const { svc, gemini } = makeService(() => broken());
    await expect(collect(svc.interpret(req))).rejects.toThrow('status 503');
    expect(gemini.calls).toHaveLength(1);
  });

  it('discovers models when none are configured, Flash-Lite first', async () => {
    const { svc, gemini } = makeService((m) => (m === 'gemini-3.8-flash-lite' ? apiError(503) : chunks('d')), {
      GEMINI_MODEL: '',
      GEMINI_FALLBACK_MODELS: '',
    });
    gemini.listed = ['gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.8-flash-lite', 'gemini-3.6-flash-lite'];
    const served: ServedBy = {};
    expect(await collect(svc.interpret(req, undefined, served))).toBe('d');
    expect((svc as unknown as { appModels: string[] }).appModels).toEqual([
      'gemini-3.8-flash-lite',
      'gemini-3.6-flash-lite',
      'gemini-3.8-flash',
      'gemini-3.5-flash',
    ]);
    expect(served).toEqual({ provider: 'GEMINI', model: 'gemini-3.6-flash-lite' });
  });
});

describe('AiService (own key)', () => {
  const ownAdapter = (behaviour: () => AsyncGenerator<string> | Error) => {
    const calls: string[] = [];
    const adapter: AiProviderAdapter = {
      id: 'OPENAI',
      label: 'OpenAI',
      async *stream(args) {
        calls.push(args.model);
        const r = behaviour();
        if (r instanceof Error) throw r;
        yield* r;
      },
      listModels: async () => [],
      classify: (e) => ((e as { status?: number }).status === 401 ? 'auth' : (e as { status?: number }).status === 503 ? 'busy' : 'other'),
    };
    return { adapter, calls };
  };

  it('uses the user key and reports the serving model', async () => {
    const { svc } = makeService(() => chunks('app'));
    const { adapter, calls } = ownAdapter(() => chunks('mine'));
    svc.adapters.OPENAI = adapter;
    const served: ServedBy = {};
    const out = await collect(svc.interpret(req, { provider: 'OPENAI', apiKey: 'k', model: 'gpt-x' }, served));
    expect(out).toBe('mine');
    expect(calls).toEqual(['gpt-x']);
    expect(served).toEqual({ provider: 'OPENAI', model: 'gpt-x' });
  });

  it('reports an invalid own key as AiKeyError without retrying', async () => {
    const { svc } = makeService(() => chunks('app'));
    const { adapter, calls } = ownAdapter(() => apiError(401));
    svc.adapters.OPENAI = adapter;
    const err = await collect(svc.interpret(req, { provider: 'OPENAI', apiKey: 'bad', model: 'gpt-x' })).catch((e) => e);
    expect(err).toBeInstanceOf(AiKeyError);
    expect(err.kind).toBe('auth');
    expect(calls).toHaveLength(1);
  });

  it('retries a busy provider for an own key, then gives up', async () => {
    const { svc } = makeService(() => chunks('app'));
    const { adapter, calls } = ownAdapter(() => apiError(503));
    svc.adapters.OPENAI = adapter;
    await expect(collect(svc.interpret(req, { provider: 'OPENAI', apiKey: 'k', model: 'gpt-x' }))).rejects.toBeInstanceOf(
      AiBusyError,
    );
    expect(calls).toHaveLength(3);
  });
});
