import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { AiBusyError, AiKeyError } from './ai.errors';
import { AiService } from './ai.service';
import type { ServedBy } from './ai.types';
import { GeminiAdapter, rankGemini } from './providers/gemini.adapter';
import type { AiProviderAdapter, StreamArgs } from './providers/provider-adapter';

// @nestjs/config is ESM-only and Jest (CJS) can't load it; the service only needs .get().
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));

const req = {
  question: 'Що далі?',
  spreadType: 'ONE' as const,
  cards: [{ cardId: 'major-00', position: 0, reversed: false }],
  horizon: 'NOW' as const,
  at: new Date(),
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
  override async *stream(args: StreamArgs): AsyncGenerator<string> {
    this.calls.push({ model: args.model, thinking: args.thinking !== false });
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

  describe('when a model fails after text has started streaming', () => {
    /** Collects the text the client ends up with: a restart wipes what was shown so far. */
    const collectWithRestarts = async (svc: AiService) => {
      const state = { text: '', restarts: 0 };
      const onRestart = () => {
        state.text = '';
        state.restarts++;
      };
      for await (const t of svc.interpret(req, undefined, {}, onRestart)) state.text += t;
      return state;
    };
    const breaksAfter = (text: string, err: Error) =>
      (async function* () {
        yield text;
        throw err;
      })();

    it('restarts the text with a retry when the model is overloaded', async () => {
      const { svc, gemini } = makeService((_, n) => (n === 1 ? breaksAfter('part', apiError(503)) : chunks('full')));
      expect(await collectWithRestarts(svc)).toEqual({ text: 'full', restarts: 1 });
      expect(gemini.calls).toHaveLength(2);
    });

    it('gives up after two restarts with AiBusyError', async () => {
      const { svc, gemini } = makeService(() => breaksAfter('part', apiError(503)));
      await expect(collectWithRestarts(svc)).rejects.toBeInstanceOf(AiBusyError);
      expect(gemini.calls).toHaveLength(3);
    });

    it('reports AiBusyError, not the raw provider error, when the caller cannot restart', async () => {
      const { svc, gemini } = makeService(() => breaksAfter('part', apiError(503)));
      await expect(collect(svc.interpret(req))).rejects.toBeInstanceOf(AiBusyError);
      expect(gemini.calls).toHaveLength(1);
    });

    it('does not restart on an error that a retry would not fix', async () => {
      const { svc, gemini } = makeService(() => breaksAfter('part', apiError(400)));
      await expect(collectWithRestarts(svc)).rejects.toThrow('status 400');
      expect(gemini.calls).toHaveLength(1);
    });
  });

  it('tries a model that just stayed busy last for the next reading', async () => {
    const { svc, gemini } = makeService((m) => (m === 'primary' ? apiError(503) : chunks('b')));
    await collect(svc.interpret(req));
    gemini.calls = [];
    expect(await collect(svc.interpret(req))).toBe('b');
    expect(gemini.calls.map((c) => c.model)).toEqual(['backup']);
  });

  it('still tries a cooling-down model when every other model fails', async () => {
    let primaryBusy = true;
    const { svc, gemini } = makeService((m) =>
      m === 'primary' ? (primaryBusy ? apiError(503) : chunks('p')) : apiError(404),
    );
    await expect(collect(svc.interpret(req))).rejects.toBeInstanceOf(AiBusyError);
    primaryBusy = false;
    gemini.calls = [];
    expect(await collect(svc.interpret(req))).toBe('p');
    expect(gemini.calls.map((c) => c.model)).toEqual(['backup', 'primary']);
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
      canDisableThinking: false,
      async *stream(args) {
        calls.push(args.model);
        const r = behaviour();
        if (r instanceof Error) throw r;
        yield* r;
      },
      listModels: async () => [],
      classify: (e) =>
        (e as { status?: number }).status === 401
          ? 'auth'
          : (e as { status?: number }).status === 503
            ? 'busy'
            : 'other',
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
    const err = await collect(svc.interpret(req, { provider: 'OPENAI', apiKey: 'bad', model: 'gpt-x' })).catch(
      (e) => e,
    );
    expect(err).toBeInstanceOf(AiKeyError);
    expect(err.kind).toBe('auth');
    expect(calls).toHaveLength(1);
  });

  it('retries a busy provider for an own key, then gives up', async () => {
    const { svc } = makeService(() => chunks('app'));
    const { adapter, calls } = ownAdapter(() => apiError(503));
    svc.adapters.OPENAI = adapter;
    await expect(
      collect(svc.interpret(req, { provider: 'OPENAI', apiKey: 'k', model: 'gpt-x' })),
    ).rejects.toBeInstanceOf(AiBusyError);
    expect(calls).toHaveLength(3);
  });
});

describe('own-key rate limits and quota', () => {
  beforeAll(() => jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined));

  const own = { provider: 'GEMINI' as const, apiKey: 'k', model: 'gemini-x' };
  const geminiError = (status: number, message: string) =>
    Object.assign(new Error(JSON.stringify({ error: { code: status, message, status: 'RESOURCE_EXHAUSTED' } })), {
      status,
    });

  it('waits out a per-minute rate limit and succeeds', async () => {
    const { svc, gemini } = makeService((_, n) =>
      n === 1 ? geminiError(429, 'Too many requests. Please retry in 0.001s.') : chunks('ok'),
    );
    expect(await collect(svc.interpret(req, own))).toBe('ok');
    expect(gemini.calls).toHaveLength(2);
  });

  it('reports a persistent rate limit as AiKeyError("ratelimit") with the provider message', async () => {
    const { svc, gemini } = makeService(() => geminiError(429, 'Resource has been exhausted (e.g. check quota).'));
    svc.maxRateLimitWaitMs = 1;
    const err = await collect(svc.interpret(req, own)).catch((e) => e);
    expect(err).toBeInstanceOf(AiKeyError);
    expect(err.kind).toBe('ratelimit');
    expect(err.detail).toBe('Resource has been exhausted (e.g. check quota).');
    expect(gemini.calls).toHaveLength(3);
  });

  it('treats "limit: 0" (no billing on the key\'s project) as quota without retrying', async () => {
    const { svc, gemini } = makeService(() =>
      geminiError(429, 'Quota exceeded for metric: generate_content_free_tier_requests, limit: 0, model: gemini-x'),
    );
    const err = await collect(svc.interpret(req, own)).catch((e) => e);
    expect(err.kind).toBe('quota');
    expect(gemini.calls).toHaveLength(1);
  });
});

describe('provider error helpers', () => {
  it('classifies OpenAI insufficient_quota apart from rate limits', () => {
    const { OpenAiAdapter } =
      jest.requireActual<typeof import('./providers/openai.adapter')>('./providers/openai.adapter');
    const a = new OpenAiAdapter();
    expect(a.classify(Object.assign(new Error('x'), { status: 429, code: 'insufficient_quota' }))).toBe('quota');
    expect(a.classify(Object.assign(new Error('x'), { status: 429, code: 'rate_limit_exceeded' }))).toBe('ratelimit');
  });

  it('extracts and redacts the provider message', () => {
    const { errorDetail, retryAfterMs } =
      jest.requireActual<typeof import('./providers/provider-errors')>('./providers/provider-errors');
    const e = new Error(
      'got status: 429. {"error":{"message":"Bad key AIzaSyA1234567890abcdefghijklmnop. Please retry in 7s."}}',
    );
    expect(errorDetail(e)).toBe('Bad key [key]. Please retry in 7s.');
    expect(retryAfterMs(e)).toBe(7000);
    expect(retryAfterMs(Object.assign(new Error(''), { headers: new Headers({ 'retry-after': '3' }) }))).toBe(3000);
  });
});

describe('Gemini quota detail', () => {
  it('shows the "Quota exceeded for metric" lines instead of the boilerplate', () => {
    const { errorDetail } =
      jest.requireActual<typeof import('./providers/provider-errors')>('./providers/provider-errors');
    const body = {
      error: {
        code: 429,
        message:
          'You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate-limits.\n* Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0, model: gemini-3.8-flash\nPlease retry in 41s.',
        status: 'RESOURCE_EXHAUSTED',
      },
    };
    const expected =
      'Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0, model: gemini-3.8-flash';
    expect(errorDetail(new Error(JSON.stringify(body, null, 2)))).toBe(expected);
    // Even when the JSON can't be parsed as a whole
    expect(errorDetail(new Error(`${JSON.stringify(body, null, 2)} trailing } junk`))).toBe(expected);
  });
});
