'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GoogleButton, GoogleSlotPlaceholder, OrDivider } from '@/components/auth/GoogleButton';
import { Turnstile } from '@/components/auth/Turnstile';
import { api } from '@/lib/api';
import { useAuthConfig } from '@/lib/useAuthConfig';
import { AuthFrame, Field } from '../AuthFrame';
import { useI18n } from '@/lib/i18n';

export default function LoginPage() {
  const config = useAuthConfig();
  const { tr } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  // Turnstile tokens are single-use: remount the widget after every failed attempt.
  const [captchaKey, setCaptchaKey] = useState(0);
  const needCaptcha = !!config?.turnstileSiteKey;
  const [googleDown, setGoogleDown] = useState(false);
  // Sent here from a guest reading ("sign in to keep it"): say the reading comes along.
  const [fromGuest, setFromGuest] = useState(false);

  // Back from the redirect-mode Google sign-in with an error
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setFromGuest(params.get('from') === 'guest');
    if (params.get('error') === 'google') {
      setError(tr('Не вдалося увійти через Google. Спробуйте ще раз.', 'Google sign-in didn’t go through. Please try again.'));
    }
  }, [tr]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (needCaptcha && !captcha) return setError(tr('Зачекайте, поки завершиться перевірка на бота', 'Please wait for the bot check to finish'));
    setBusy(true);
    setError(null);
    try {
      await api('/auth/login', { method: 'POST', json: { email, password, captcha: captcha ?? undefined } });
      window.location.href = '/';
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Не вдалося увійти', 'Could not sign in'));
      setBusy(false);
      setCaptcha(null);
      setCaptchaKey((k) => k + 1);
    }
  };

  /** One reading without an account (a guest session); signing up or in later keeps it. */
  const tryAsGuest = async () => {
    if (needCaptcha && !captcha) return setError(tr('Зачекайте, поки завершиться перевірка на бота', 'Please wait for the bot check to finish'));
    setBusy(true);
    setError(null);
    try {
      await api('/auth/guest', { method: 'POST', json: { captcha: captcha ?? undefined } });
      window.location.href = '/';
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Не вдалося відчинити двері', 'Could not open the door'));
      setBusy(false);
      setCaptcha(null);
      setCaptchaKey((k) => k + 1);
    }
  };

  const open = config?.registration === 'open';

  return (
    <AuthFrame
      title={tr('Аркана', 'Arcana')}
      subtitle={
        fromGuest
          ? tr('Увійдіть — і ваше гостьове гадання перейде у ваш акаунт', 'Sign in and your guest reading moves into your account')
          : open
            ? tr('Карти таро, що відповідають на ваші питання', 'Tarot cards that answer your questions')
            : tr('Двері відчиняються лише для запрошених', 'The door opens for invited guests only')
      }
    >
      {/* While the config loads, hold the space for the Google button so the form doesn't jump */}
      {!googleDown && (config === null || config.googleClientId) && (
        <>
          {config?.googleClientId ? (
            <GoogleButton clientId={config.googleClientId} onError={setError} onUnavailable={() => setGoogleDown(true)} />
          ) : (
            <div className="mx-auto h-[44px] w-full max-w-[400px]">
              <GoogleSlotPlaceholder label={tr('Продовжити з Google', 'Continue with Google')} />
            </div>
          )}
          <OrDivider />
        </>
      )}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field
          label={tr('Пароль', 'Password')}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {needCaptcha && <Turnstile key={captchaKey} siteKey={config!.turnstileSiteKey!} onToken={setCaptcha} />}
        {error && <p className="text-center text-danger">{error}</p>}
        <button type="submit" className="btn-gold w-full" disabled={busy}>
          {busy ? tr('Відчиняю…', 'Opening…') : tr('Увійти', 'Sign in')}
        </button>
      </form>
      {config?.guest && !fromGuest && (
        <div className="mt-6 text-center">
          <button
            type="button"
            className="w-full rounded-xl border border-gold/30 px-4 py-2.5 font-display tracking-wide text-gold-bright transition-colors hover:bg-gold/10 disabled:opacity-60"
            onClick={() => void tryAsGuest()}
            disabled={busy}
          >
            {tr('Спробувати одне гадання без реєстрації', 'Try one reading without an account')}
          </button>
          <p className="mt-1 text-xs text-muted">
            {tr('Сподобається — зареєструєтесь, і гадання збережеться', 'If you like it, sign up and the reading is kept')}
          </p>
        </div>
      )}
      <p className="mt-6 text-center text-sm text-muted">
        {open ? (
          <>
            {tr('Вперше тут?', 'New here?')}{' '}
            <Link href="/register" className="text-gold hover:underline">
              {tr('Створити акаунт', 'Create an account')}
            </Link>
          </>
        ) : (
          <span className="italic">
            {tr(
              'Немає акаунта? Попросіть запрошення у того, хто дав вам це посилання.',
              'No account? Ask whoever gave you this link for an invitation.',
            )}
          </span>
        )}
      </p>
    </AuthFrame>
  );
}
