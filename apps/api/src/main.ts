import { ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { initMonitoring, ReportingExceptionFilter } from './common/monitoring';
import { langMiddleware } from './common/i18n';
import { parseTrustProxy } from './common/trust-proxy';
import { proxyGate } from './common/proxy-gate';

async function bootstrap() {
  initMonitoring();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const { httpAdapter } = app.get(HttpAdapterHost);
  app.useGlobalFilters(new ReportingExceptionFilter(httpAdapter));
  // Requests arrive through the Next.js proxy (and Render's load balancer).
  // How many of those hops to trust decides req.ip, which the rate limiter keys on.
  app.set('trust proxy', parseTrustProxy(process.env.TRUST_PROXY));
  app.setGlobalPrefix('api');
  // Only traffic proxied by the web app (see common/proxy-gate.ts); off without PROXY_SECRET.
  app.use(proxyGate(process.env.PROXY_SECRET || undefined));
  app.use(cookieParser());
  app.use(langMiddleware);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 4000);
}
void bootstrap();
