'use client';

import type { Lang } from '@tarot/shared';
import { MotionConfig } from 'motion/react';
import { useEffect } from 'react';
import { I18nProvider } from '@/lib/i18n';
import { initMonitoring } from '@/lib/monitoring';

export function Providers({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  useEffect(() => initMonitoring(), []);
  return (
    <I18nProvider initial={lang}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </I18nProvider>
  );
}
