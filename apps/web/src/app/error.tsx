'use client';

import { useEffect } from 'react';
import { ErrorScreen } from '@/components/ErrorScreen';
import { reportError } from '@/lib/monitoring';

/** Error boundary for every route: a friendly screen instead of a blank page. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <ErrorScreen
      title="Карта лягла догори дриґом"
      text="На цій сторінці щось пішло не так. Ми вже знаємо про це. Спробуйте ще раз або поверніться на головну."
      onRetry={reset}
    />
  );
}
