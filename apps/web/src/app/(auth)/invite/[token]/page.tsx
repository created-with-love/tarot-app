'use client';

import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuthConfig } from '@/lib/useAuthConfig';
import { AuthFrame } from '../../AuthFrame';
import { SignUpForm } from '../../SignUpForm';

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [valid, setValid] = useState<boolean | null>(null);
  const config = useAuthConfig();

  useEffect(() => {
    api<{ valid: boolean }>(`/invites/${encodeURIComponent(token)}`)
      .then((r) => setValid(r.valid))
      .catch(() => setValid(false));
  }, [token]);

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
      {config ? <SignUpForm config={config} inviteToken={token} /> : null}
      <p className="mt-6 text-center text-sm text-muted">
        Вже маєте акаунт?{' '}
        <Link href="/login" className="text-gold hover:underline">
          Увійти
        </Link>
      </p>
    </AuthFrame>
  );
}
