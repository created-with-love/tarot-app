import type { NextFunction, Request, Response } from 'express';
import { proxyGate } from './proxy-gate.middleware';

function run(secret: string | undefined, path: string, header?: string) {
  const req = { path, headers: header === undefined ? {} : { 'x-proxy-secret': header } } as unknown as Request;
  let status = 0;
  const res = { status: (s: number) => ((status = s), res), json: () => res } as unknown as Response;
  let passed = false;
  proxyGate(secret)(req, res, (() => (passed = true)) as NextFunction);
  return passed ? 'next' : status;
}

describe('proxyGate', () => {
  it('is off without a secret', () => {
    expect(run(undefined, '/api/readings')).toBe('next');
  });

  it('lets requests with the right secret through', () => {
    expect(run('s3cret-value', '/api/readings', 's3cret-value')).toBe('next');
  });

  it('rejects a missing or wrong secret', () => {
    expect(run('s3cret-value', '/api/readings')).toBe(403);
    expect(run('s3cret-value', '/api/readings', 'wrong')).toBe(403);
    expect(run('s3cret-value', '/api/readings', 's3cret-valuX')).toBe(403);
  });

  it('keeps health checks open for the keep-alive pinger', () => {
    expect(run('s3cret-value', '/api/health')).toBe('next');
    expect(run('s3cret-value', '/api/health/db')).toBe('next');
    expect(run('s3cret-value', '/api/healthz')).toBe(403);
  });
});
