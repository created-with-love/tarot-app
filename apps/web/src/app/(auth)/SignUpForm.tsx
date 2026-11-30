'use client';

import type { AuthConfig } from '@tarot/shared';
import { useState } from 'react';
import { GoogleButton, OrDivider } from '@/components/auth/GoogleButton';
import { Turnstile } from '@/components/auth/Turnstile';
import { api } from '@/lib/api';
import { Field } from './AuthFrame';
import { useI18n } from '@/lib/i18n';

/** Registration: Google or email + password (+ Turnstile). Optional invite token. */
export function SignUpForm({ config, inviteToken }: { config: AuthConfig; inviteToken?: string }) {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const { tr } = useI18n();
  const [captcha, setCaptcha] = useState<string | null>(null);
  // Turnstile tokens are single-use: remount the widget after every failed attempt.
  const [captchaKey, setCaptchaKey] = useState(0);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleDown, setGoogleDown] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const needCaptcha = !!config.turnstileSiteKey;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agree) return setError(tr('Підтвердіть згоду з умовами та політикою конфіденційності', 'Please accept the terms and the privacy policy'));
    if (needCaptcha && !captcha) return setError(tr('Зачекайте, поки завершиться перевірка на бота', 'Please wait for the bot check to finish'));
    setBusy(true);
    setError(null);
    try {
      await api('/auth/register', {
        method: 'POST',
        json: { ...form, inviteToken, captcha: captcha ?? undefined },
      });
      window.location.href = '/';
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Не вдалося зареєструватися', 'Could not sign up'));
      setBusy(false);
      setCaptcha(null);
      setCaptchaKey((k) => k + 1);
    }
  };

  return (
    <>
      {config.googleClientId && !googleDown && (
        <>
          <GoogleButton clientId={config.googleClientId} inviteToken={inviteToken} onError={setError} onUnavailable={() => setGoogleDown(true)} />
          <p className="mt-2 text-center text-xs text-muted">
            {tr('Продовжуючи через Google, ви погоджуєтесь з', 'By continuing with Google you agree to the')}{' '}
            <a href="/terms" className="underline hover:text-gold">{tr('умовами', 'terms')}</a> {tr('і', 'and the')}{' '}
            <a href="/privacy" className="underline hover:text-gold">{tr('політикою конфіденційності', 'privacy policy')}</a>.
          </p>
          <OrDivider />
        </>
      )}
      <form onSubmit={submit} className="space-y-4">
        <Field label={tr('Як до вас звертатися', 'What should we call you')} required maxLength={60} value={form.name} onChange={set('name')} autoComplete="given-name" />
        <Field label="Email" type="email" required value={form.email} onChange={set('email')} autoComplete="email" />
        <Field
          label={tr('Пароль (від 8 символів)', 'Password (8+ characters)')}
          type="password"
          required
          minLength={8}
          value={form.password}
          onChange={set('password')}
          autoComplete="new-password"
        />
        <label className="flex items-start gap-2 text-sm text-muted">
          <input type="checkbox" className="mt-1 accent-[var(--gold)]" checked={agree} onChange={(e) => { setAgree(e.target.checked); setError(null); }} />
          <span>
            {tr('Мені є 16 років, і я погоджуюсь з', 'I am 16 or older and I agree to the')}{' '}
            <a href="/terms" target="_blank" className="underline hover:text-gold">{tr('умовами', 'terms')}</a> {tr('та', 'and the')}{' '}
            <a href="/privacy" target="_blank" className="underline hover:text-gold">{tr('політикою конфіденційності', 'privacy policy')}</a>
          </span>
        </label>
        {needCaptcha && <Turnstile key={captchaKey} siteKey={config.turnstileSiteKey!} onToken={setCaptcha} />}
        {error && <p className="text-center text-danger">{error}</p>}
        <button type="submit" className="btn-gold w-full" disabled={busy}>
          {busy ? tr('Відкриваю двері…', 'Opening the door…') : tr('Створити акаунт', 'Create account')}
        </button>
      </form>
    </>
  );
}
