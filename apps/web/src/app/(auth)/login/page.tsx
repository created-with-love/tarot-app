'use client';

import Link from 'next/link';
import { useState } from 'react';
import { GoogleButton, OrDivider } from '@/components/auth/GoogleButton';
import { Turnstile } from '@/components/auth/Turnstile';
import { api } from '@/lib/api';
import { useAuthConfig } from '@/lib/useAuthConfig';
import { AuthFrame, Field } from '../AuthFrame';

export default function LoginPage() {
  const config = useAuthConfig();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  // Turnstile tokens are single-use: remount the widget after every failed attempt.
  const [captchaKey, setCaptchaKey] = useState(0);
  const needCaptcha = !!config?.turnstileSiteKey;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (needCaptcha && !captcha) return setError('Зачекайте, поки завершиться перевірка на бота');
    setBusy(true);
    setError(null);
    try {
      await api('/auth/login', { method: 'POST', json: { email, password, captcha: captcha ?? undefined } });
      window.location.href = '/';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося увійти');
      setBusy(false);
      setCaptcha(null);
      setCaptchaKey((k) => k + 1);
    }
  };

  const open = config?.registration === 'open';

  return (
    <AuthFrame title="Аркана" subtitle={open ? 'Карти таро, що відповідають на ваші питання' : 'Двері відчиняються лише для запрошених'}>
      {config?.googleClientId && (
        <>
          <GoogleButton clientId={config.googleClientId} onError={setError} />
          <OrDivider />
        </>
      )}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field
          label="Пароль"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {needCaptcha && <Turnstile key={captchaKey} siteKey={config!.turnstileSiteKey!} onToken={setCaptcha} />}
        {error && <p className="text-center text-danger">{error}</p>}
        <button type="submit" className="btn-gold w-full" disabled={busy}>
          {busy ? 'Відчиняю…' : 'Увійти'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {open ? (
          <>
            Вперше тут?{' '}
            <Link href="/register" className="text-gold hover:underline">
              Створити акаунт
            </Link>
          </>
        ) : (
          <span className="italic">Немає акаунта? Попросіть запрошення у того, хто дав вам це посилання.</span>
        )}
      </p>
    </AuthFrame>
  );
}
