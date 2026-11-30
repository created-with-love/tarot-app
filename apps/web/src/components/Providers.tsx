'use client';

import { MotionConfig } from 'motion/react';
import { useEffect } from 'react';
import { initMonitoring } from '@/lib/monitoring';

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => initMonitoring(), []);
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
