'use client';

import Link from 'next/link';
import { useAuthConfig } from '@/lib/useAuthConfig';
import { AuthFrame } from '../AuthFrame';
import { SignUpForm } from '../SignUpForm';

export default function RegisterPage() {
  const config = useAuthConfig();

  if (!config) {
    return (
      <AuthFrame title="Аркана">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border border-gold/20 border-t-gold" />
      </AuthFrame>
    );
  }

  if (config.registration !== 'open') {
    return (
      <AuthFrame title="Лише за запрошенням" subtitle="Зараз зареєструватися можна тільки за посиланням-запрошенням">
        <Link href="/login" className="btn-gold w-full">
          До входу
        </Link>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Ласкаво просимо" subtitle="Створіть свій ключ до колоди">
      <SignUpForm config={config} />
      <p className="mt-6 text-center text-sm text-muted">
        Вже маєте акаунт?{' '}
        <Link href="/login" className="text-gold hover:underline">
          Увійти
        </Link>
      </p>
    </AuthFrame>
  );
}
