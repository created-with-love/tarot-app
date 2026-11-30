'use client';

import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { AuthFrame, Field } from '../../AuthFrame';

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [valid, setValid] = useState<boolean | null>(null);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ valid: boolean }>(`/invites/${encodeURIComponent(token)}`)
      .then((r) => setValid(r.valid))
      .catch(() => setValid(false));
  }, [token]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/auth/register', { method: 'POST', json: { ...form, inviteToken: token } });
      window.location.href = '/';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося зареєструватися');
      setBusy(false);
    }
  };

  if (valid === null) {
    return (
      <AuthFrame title="Запрошення">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border border-gold/20 border-t-gold" />
      </AuthFrame>
    );
  }

  if (!valid) {
    return (
      <AuthFrame title="Запрошення згасло" subtitle="Це посилання недійсне, прострочене або вже використане">
        <Link href="/login" className="btn-gold w-full">
          До входу
        </Link>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Вас запрошено" subtitle="Створіть свій ключ до колоди">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Як до вас звертатися" required maxLength={60} value={form.name} onChange={set('name')} autoComplete="given-name" />
        <Field label="Email" type="email" required value={form.email} onChange={set('email')} autoComplete="email" />
        <Field
          label="Пароль (від 8 символів)"
          type="password"
          required
          minLength={8}
          value={form.password}
          onChange={set('password')}
          autoComplete="new-password"
        />
        {error && <p className="text-center text-danger">{error}</p>}
        <button type="submit" className="btn-gold w-full" disabled={busy}>
          {busy ? 'Відкриваю двері…' : 'Увійти до кола'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Вже маєте акаунт?{' '}
        <Link href="/login" className="text-gold hover:underline">
          Увійти
        </Link>
      </p>
    </AuthFrame>
  );
}
