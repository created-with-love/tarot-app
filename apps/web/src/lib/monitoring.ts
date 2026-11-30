'use client';

import * as Sentry from '@sentry/browser';

let started = false;

/** Browser error monitoring — only when NEXT_PUBLIC_SENTRY_DSN is set at build time. */
export function initMonitoring() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (started || !dsn) return;
  started = true;
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV,
    tracesSampleRate: 0,
    // Never send what people type (questions), cookies or query strings.
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    beforeBreadcrumb: (b) => (b.category === 'ui.input' ? null : b),
  });
}

export function reportError(err: unknown) {
  if (started) Sentry.captureException(err);
}
