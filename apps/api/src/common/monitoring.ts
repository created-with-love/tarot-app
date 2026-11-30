import { ArgumentsHost, Catch, HttpException, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import * as Sentry from '@sentry/node';

/**
 * Error monitoring with Sentry — enabled only when SENTRY_DSN is set.
 * No PII: bodies, cookies, headers and query strings are never collected
 * (and stripped again in beforeSend as a second line of defence).
 */
export function initMonitoring() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    // Sentry 11 collects request bodies, cookies and headers by default. Ours carry
    // questions, passwords and API keys — collect none of it.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    tracesSampleRate: 0,
    beforeSend(event) {
      if (event.request) {
        delete event.request.cookies;
        delete event.request.data;
        if (event.request.headers) {
          delete event.request.headers.cookie;
          delete event.request.headers.authorization;
        }
      }
      return event;
    },
  });
  new Logger('Monitoring').log('Sentry enabled');
}

export function reportError(err: unknown, tags?: Record<string, string>) {
  if (!Sentry.isInitialized()) return;
  Sentry.withScope((scope) => {
    if (tags) scope.setTags(tags);
    Sentry.captureException(err);
  });
}

/** Reports unexpected errors (5xx / non-HTTP), then lets Nest build the response as usual. */
@Catch()
export class ReportingExceptionFilter extends BaseExceptionFilter {
  override catch(exception: unknown, host: ArgumentsHost) {
    const status = exception instanceof HttpException ? exception.getStatus() : 500;
    if (status >= 500) reportError(exception);
    super.catch(exception, host);
  }
}
