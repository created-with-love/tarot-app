'use client';

import type { AiProviderId, KeysState } from '@tarot/shared';
import clsx from 'clsx';
import { Check, ExternalLink, KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useApp } from '../shell/AppContext';
import { useI18n } from '@/lib/i18n';

export const PROVIDERS: Record<
  AiProviderId,
  { name: string; note: [uk: string, en: string]; keyUrl: string; keyHint: string; placeholder: string }
> = {
  GEMINI: {
    name: 'Google Gemini',
    note: [
      'Безкоштовний ключ з Google AI Studio. Окрема від Аркани квота — гадання не залежать від загального ліміту.',
      'A free key from Google AI Studio. Its quota is separate from Arcana’s, so your readings don’t depend on the shared limit.',
    ],
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'Google AI Studio → Get API key → Create API key',
    placeholder: 'AIza…',
  },
  OPENAI: {
    name: 'OpenAI (ChatGPT)',
    note: [
      'Платний API-ключ: кожне гадання коштує частки цента з балансу вашого акаунта OpenAI. Підписка ChatGPT Plus тут не діє.',
      'A paid API key: each reading costs a fraction of a cent from your OpenAI account balance. A ChatGPT Plus subscription doesn’t apply here.',
    ],
    keyUrl: 'https://platform.openai.com/api-keys',
    keyHint: 'platform.openai.com → API keys → Create new secret key',
    placeholder: 'sk-…',
  },
  ANTHROPIC: {
    name: 'Anthropic Claude',
    note: ['Платний API-ключ: оплата з балансу вашого акаунта Anthropic Console.', 'A paid API key, billed to your Anthropic Console balance.'],
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyHint: 'console.anthropic.com → API Keys → Create Key',
    placeholder: 'sk-ant-…',
  },
};
const ORDER: AiProviderId[] = ['GEMINI', 'OPENAI', 'ANTHROPIC'];

export function AiSettings() {
  const { usage, refreshUsage } = useApp();
  const { tr } = useI18n();
  const [state, setState] = useState<KeysState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api<KeysState>('/keys').then(setState).catch((e: Error) => setError(e.message));
  }, []);

  const run = async (label: string, fn: () => Promise<KeysState>) => {
    setBusy(label);
    setError(null);
    try {
      setState(await fn());
      await refreshUsage();
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Щось пішло не так', 'Something went wrong'));
    } finally {
      setBusy(null);
    }
  };

  const activate = (provider: AiProviderId | null) =>
    run(`activate-${provider}`, () => api<KeysState>('/keys', { method: 'PUT', json: { provider } }));
  const remove = (provider: AiProviderId) => {
    const msg = tr(
      `Видалити ключ ${PROVIDERS[provider].name} з Аркани?\n\n` +
        'Ключ буде остаточно стерто з нашої бази даних — ми більше не зможемо ним користуватися. ' +
        'Тлумачення знову робитиме безкоштовний ключ Аркани.\n\n' +
        'Щоб повністю закрити доступ, ключ також варто відкликати в кабінеті провайдера.',
      `Remove your ${PROVIDERS[provider].name} key from Arcana?\n\n` +
        'The key will be permanently erased from our database — we won’t be able to use it any more. ' +
        'Readings will go back to Arcana’s free key.\n\n' +
        'To close access completely, also revoke the key in the provider’s console.',
    );
    if (!confirm(msg)) return;
    void run(`remove-${provider}`, () => api<KeysState>(`/keys/${provider}`, { method: 'DELETE' }));
  };

  if (!state) {
    return <div className="panel shimmer h-40 rounded-2xl" aria-label={tr('Завантаження', 'Loading')} />;
  }

  const appActive = state.active === null;
  return (
    <section className="space-y-4">
      <div className="space-y-2">
        <Option
          active={appActive}
          title={tr('Безкоштовний ключ Аркани', 'Arcana’s free key')}
          subtitle={
            <>
              Gemini Flash-Lite · {appActive && usage
                ? tr(`сьогодні ${usage.used} з ${usage.limit}`, `today ${usage.used} of ${usage.limit}`)
                : tr('кілька гадань на добу', 'a few readings a day')}
            </>
          }
          onSelect={() => void activate(null)}
          busy={busy === 'activate-null'}
        />
        {state.keys.map((k) => (
          <Option
            key={k.provider}
            active={state.active === k.provider}
            title={`${tr('Мій ключ', 'My key')} · ${PROVIDERS[k.provider].name}`}
            subtitle={
              <>
                {k.model} · ••••{k.last4}
              </>
            }
            onSelect={() => void activate(k.provider)}
            busy={busy === `activate-${k.provider}`}
            extra={
              <button
                className="btn-ghost shrink-0 text-sm hover:!text-danger"
                onClick={() => remove(k.provider)}
                disabled={!!busy}
                aria-label={`${tr('Видалити ключ', 'Remove key')} ${PROVIDERS[k.provider].name}`}
              >
                <Trash2 size={16} />
                <span className="hidden sm:inline">{busy === `remove-${k.provider}` ? tr('Видаляю…', 'Removing…') : tr('Видалити ключ', 'Remove key')}</span>
              </button>
            }
          />
        ))}
      </div>

      {error && <p className="text-center text-danger">{error}</p>}

      {state.enabled ? (
        <AddKey
          existing={state.keys.map((k) => k.provider)}
          onSaved={async (s) => {
            setState(s);
            await refreshUsage();
          }}
        />
      ) : (
        <p className="panel rounded-xl px-5 py-4 text-muted">{tr('Підключення власних ключів тимчасово недоступне.', 'Connecting your own keys is temporarily unavailable.')}</p>
      )}

      <p className="flex gap-2 text-sm text-muted">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-gold-dim" />
        {tr(
          'Ключ зберігається зашифрованим і ніколи не показується повністю — ні вам, ні в логах. Кнопка «Видалити ключ» остаточно стирає його з нашої бази. Запити з вашим ключем оплачуються з вашого акаунта у провайдера.',
          'The key is stored encrypted and is never shown in full — not to you, not in logs. “Remove key” erases it from our database for good. Requests with your key are billed to your account with the provider.',
        )}
      </p>
    </section>
  );
}

function Option({
  active,
  title,
  subtitle,
  onSelect,
  busy,
  extra,
}: {
  active: boolean;
  title: string;
  subtitle: React.ReactNode;
  onSelect: () => void;
  busy?: boolean;
  extra?: React.ReactNode;
}) {
  const { tr } = useI18n();
  return (
    <div
      className={clsx(
        'panel flex items-center gap-3 rounded-xl px-4 py-3 transition-colors',
        active && 'shadow-[0_0_0_1px_var(--gold)]',
      )}
    >
      <button
        role="radio"
        aria-checked={active}
        onClick={onSelect}
        disabled={active || busy}
        className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default"
      >
        <span
          className={clsx(
            'grid h-5 w-5 shrink-0 place-items-center rounded-full border',
            active ? 'border-gold bg-gold text-bg' : 'border-line',
          )}
        >
          {active && <Check size={13} strokeWidth={3} />}
        </span>
        <span className="min-w-0">
          <span className="block font-display text-lg text-text">{title}</span>
          <span className="block truncate text-sm text-muted">{busy ? tr('Перемикаю…', 'Switching…') : subtitle}</span>
        </span>
      </button>
      {extra}
    </div>
  );
}

function AddKey({ existing, onSaved }: { existing: AiProviderId[]; onSaved: (s: KeysState) => Promise<void> }) {
  const [provider, setProvider] = useState<AiProviderId>('GEMINI');
  const [apiKey, setApiKey] = useState('');
  const [models, setModels] = useState<string[] | null>(null);
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const info = PROVIDERS[provider];
  const { tr } = useI18n();

  const reset = (p: AiProviderId) => {
    setProvider(p);
    setApiKey('');
    setModels(null);
    setError(null);
  };

  const check = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ models: string[]; suggested: string }>('/keys/check', {
        method: 'POST',
        json: { provider, apiKey: apiKey.trim() },
      });
      setModels(r.models);
      setModel(r.suggested);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Не вдалося перевірити ключ', 'Could not check the key'));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const s = await api<KeysState>(`/keys/${provider}`, {
        method: 'PUT',
        json: { apiKey: apiKey.trim(), model, activate: true },
      });
      await onSaved(s);
      reset(provider);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Не вдалося зберегти ключ', 'Could not save the key'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel rounded-2xl px-5 py-5">
      <h3 className="mb-3 flex items-center gap-2 font-display text-lg text-gold-bright">
        <KeyRound size={18} /> {existing.length ? tr('Додати або замінити ключ', 'Add or replace a key') : tr('Підключити власний ключ', 'Connect your own key')}
      </h3>
      <div className="mb-4 flex flex-wrap gap-1" role="radiogroup" aria-label={tr('Провайдер', 'Provider')}>
        {ORDER.map((p) => (
          <button
            key={p}
            role="radio"
            aria-checked={provider === p}
            onClick={() => reset(p)}
            className={clsx(
              'rounded-full border px-3 py-1 font-display text-sm tracking-wide transition-colors',
              provider === p ? 'border-gold/70 bg-gold/10 text-gold-bright' : 'border-line text-muted hover:text-text',
            )}
          >
            {PROVIDERS[p].name}
            {existing.includes(p) && ' ✓'}
          </button>
        ))}
      </div>
      <p className="mb-2 text-sm text-muted">{tr(...info.note)}</p>
      <a href={info.keyUrl} target="_blank" rel="noreferrer" className="mb-4 inline-flex items-center gap-1 text-sm text-gold hover:underline">
        {tr('Де взяти ключ:', 'Where to get a key:')} {info.keyHint} <ExternalLink size={13} />
      </a>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="password"
          autoComplete="off"
          spellCheck={false}
          className="field font-mono text-sm"
          placeholder={info.placeholder}
          value={apiKey}
          onChange={(e) => {
            setApiKey(e.target.value);
            setModels(null);
          }}
          aria-label={`${tr('API-ключ', 'API key')} ${info.name}`}
        />
        <button className="btn-gold shrink-0" onClick={() => void check()} disabled={busy || apiKey.trim().length < 10}>
          {busy && !models ? tr('Перевіряю…', 'Checking…') : tr('Перевірити', 'Check')}
        </button>
      </div>

      {models && (
        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="mb-1 block font-display text-sm tracking-wide text-gold-dim">
              {tr('Ключ працює ✓ Модель для тлумачень', 'The key works ✓ Model for readings')}
            </span>
            <select className="field select" value={model} onChange={(e) => setModel(e.target.value)}>
              {models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <button className="btn-gold w-full" onClick={() => void save()} disabled={busy}>
            {busy ? tr('Зберігаю…', 'Saving…') : tr('Зберегти і використовувати', 'Save and use')}
          </button>
        </div>
      )}
      {error && <p className="mt-3 text-center text-danger">{error}</p>}
    </div>
  );
}
