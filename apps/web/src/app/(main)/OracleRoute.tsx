'use client';

import { Oracle } from '@/components/oracle/Oracle';
import { useApp } from '@/components/shell/AppContext';

export function OracleRoute({ readingId }: { readingId?: string }) {
  const { resetKey } = useApp();
  return <Oracle key={`${resetKey}-${readingId ?? 'new'}`} readingId={readingId} />;
}
