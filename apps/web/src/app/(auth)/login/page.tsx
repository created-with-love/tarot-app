'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { AuthFrame, Field } from '../AuthFrame';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/auth/login', { method: 'POST', json: { email, password } });
      window.location.href = '/';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося увійти');
      setBusy(false);
    }
  };

  return (
    <AuthFrame title="Аркана" subtitle="Двері відчиняються лише для запрошених">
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
        {error && <p className="text-center text-danger">{error}</p>}
        <button type="submit" className="btn-gold w-full" disabled={busy}>
          {busy ? 'Відчиняю…' : 'Увійти'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm italic text-muted">Немає акаунта? Попросіть запрошення у того, хто дав вам це посилання.</p>
    </AuthFrame>
  );
}
