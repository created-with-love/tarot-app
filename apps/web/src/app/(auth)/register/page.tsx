'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuthConfig } from '@/lib/useAuthConfig';
import { AuthFrame } from '../AuthFrame';
import { SignUpForm } from '../SignUpForm';
import { useI18n } from '@/lib/i18n';

export default function RegisterPage() {
  const config = useAuthConfig();
  const { tr } = useI18n();
  // Sent here from a guest reading: say the reading is kept.
  const [fromGuest, setFromGuest] = useState(false);
  useEffect(() => setFromGuest(new URLSearchParams(window.location.search).get('from') === 'guest'), []);

  if (!config) {
    return (
      <AuthFrame title={tr('Аркана', 'Arcana')}>
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border border-gold/20 border-t-gold" />
      </AuthFrame>
    );
  }

  if (config.registration !== 'open') {
    return (
      <AuthFrame
        title={tr('Лише за запрошенням', 'Invitation only')}
        subtitle={tr('Зараз зареєструватися можна тільки за посиланням-запрошенням', 'Right now you can only sign up with an invite link')}
      >
        <Link href="/login" className="btn-gold w-full">
          {tr('До входу', 'To sign in')}
        </Link>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title={tr('Ласкаво просимо', 'Welcome')}
      subtitle={
        fromGuest
          ? tr('Створіть акаунт — і ваше гостьове гадання збережеться', 'Create an account and your guest reading is kept')
          : tr('Створіть свій ключ до колоди', 'Create your key to the deck')
      }
    >
      <SignUpForm config={config} />
      <p className="mt-6 text-center text-sm text-muted">
        {tr('Вже маєте акаунт?', 'Already have an account?')}{' '}
        <Link href={fromGuest ? '/login?from=guest' : '/login'} className="text-gold hover:underline">
          {tr('Увійти', 'Sign in')}
        </Link>
      </p>
    </AuthFrame>
  );
}
