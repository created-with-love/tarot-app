import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { proxyGate } from './common/http/proxy-gate.middleware';
import { parseTrustProxy } from './common/http/trust-proxy';
import { langMiddleware } from './common/i18n';
import { ReportingExceptionFilter } from './infrastructure/monitoring/reporting-exception.filter';
import { initMonitoring } from './infrastructure/monitoring/sentry';

async function bootstrap() {
  // Before Nest starts, so errors during bootstrap are reported too.
  initMonitoring();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);

  // Requests arrive through the Next.js proxy (and Render's load balancer).
  // How many of those hops to trust decides req.ip, which the rate limiter keys on.
  app.set('trust proxy', parseTrustProxy(config.get<string>('TRUST_PROXY')));
  app.setGlobalPrefix('api');

  // Order matters: the gate rejects foreign traffic before any work is done;
  // the language middleware needs the parsed cookies.
  app.use(proxyGate(config.get<string>('PROXY_SECRET') || undefined));
  app.use(cookieParser());
  app.use(langMiddleware);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new ReportingExceptionFilter(app.get(HttpAdapterHost).httpAdapter));
  app.enableShutdownHooks();

  await app.listen(config.getOrThrow<number>('PORT'));
}
void bootstrap();
