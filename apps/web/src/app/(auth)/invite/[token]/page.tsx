'use client';

import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuthConfig } from '@/lib/useAuthConfig';
import { AuthFrame } from '../../AuthFrame';
import { SignUpForm } from '../../SignUpForm';
import { useI18n } from '@/lib/i18n';

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [valid, setValid] = useState<boolean | null>(null);
  const config = useAuthConfig();
  const { tr } = useI18n();

  useEffect(() => {
    api<{ valid: boolean }>(`/invites/${encodeURIComponent(token)}`)
      .then((r) => setValid(r.valid))
      .catch(() => setValid(false));
  }, [token]);

  if (valid === null) {
    return (
      <AuthFrame title={tr('Запрошення', 'Invitation')}>
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border border-gold/20 border-t-gold" />
      </AuthFrame>
    );
  }

  if (!valid) {
    return (
      <AuthFrame
        title={tr('Запрошення згасло', 'The invitation has faded')}
        subtitle={tr('Це посилання недійсне, прострочене або вже використане', 'This link is invalid, expired or already used')}
      >
        <Link href="/login" className="btn-gold w-full">
          {tr('До входу', 'To sign in')}
        </Link>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title={tr('Вас запрошено', 'You are invited')} subtitle={tr('Створіть свій ключ до колоди', 'Create your key to the deck')}>
      {config ? <SignUpForm config={config} inviteToken={token} /> : null}
      <p className="mt-6 text-center text-sm text-muted">
        {tr('Вже маєте акаунт?', 'Already have an account?')}{' '}
        <Link href="/login" className="text-gold hover:underline">
          {tr('Увійти', 'Sign in')}
        </Link>
      </p>
    </AuthFrame>
  );
}
