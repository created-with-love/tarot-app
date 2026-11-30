'use client';

import { useEffect } from 'react';
import { reportError } from '@/lib/monitoring';
import { langFromDocument } from '@/lib/i18n';

/** Last-resort boundary when the root layout itself fails (renders its own <html>). */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  // No providers here (this replaces the root layout), so read the language cookie directly.
  const en = langFromDocument() === 'en';
  return (
    <html lang={en ? 'en' : 'uk'}>
      <body style={{ background: '#0a0714', color: '#efe8d8', fontFamily: 'Georgia, serif', textAlign: 'center', padding: '20vh 16px' }}>
        <h1 style={{ color: '#d6b56c', fontWeight: 400 }}>{en ? 'Arcana is temporarily unavailable' : 'Аркана тимчасово недоступна'}</h1>
        <p style={{ color: '#b9b0cb' }}>{en ? 'Try reloading the page in a minute.' : 'Спробуйте оновити сторінку за хвилину.'}</p>
        <button onClick={reset} style={{ marginTop: 24, padding: '10px 24px', borderRadius: 999, border: 0, background: '#d6b56c', color: '#1a1206', cursor: 'pointer' }}>
          {en ? 'Try again' : 'Спробувати ще раз'}
        </button>
      </body>
    </html>
  );
}
