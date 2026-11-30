'use client';

import { useEffect } from 'react';
import { ErrorScreen } from '@/components/ErrorScreen';
import { reportError } from '@/lib/monitoring';
import { useI18n } from '@/lib/i18n';

/** Error boundary for every route: a friendly screen instead of a blank page. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  const { tr } = useI18n();
  return (
    <ErrorScreen
      title={tr('Карта лягла догори дриґом', 'A card landed upside down')}
      text={tr(
        'На цій сторінці щось пішло не так. Ми вже знаємо про це. Спробуйте ще раз або поверніться на головну.',
        'Something went wrong on this page. We already know about it. Try again or go back home.',
      )}
      onRetry={reset}
    />
  );
}
