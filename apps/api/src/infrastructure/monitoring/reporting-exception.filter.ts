import { ArgumentsHost, Catch, HttpException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { reportError } from './sentry';

/** Reports unexpected errors (5xx / non-HTTP), then lets Nest build the response as usual. */
@Catch()
export class ReportingExceptionFilter extends BaseExceptionFilter {
  override catch(exception: unknown, host: ArgumentsHost) {
    const status = exception instanceof HttpException ? exception.getStatus() : 500;
    if (status >= 500) reportError(exception);
    super.catch(exception, host);
  }
}
