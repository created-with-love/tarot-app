import { parseTrustProxy } from './trust-proxy';

describe('parseTrustProxy', () => {
  it('keeps the legacy behaviour when unset', () => {
    expect(parseTrustProxy(undefined)).toBe(true);
    expect(parseTrustProxy('  ')).toBe(true);
  });

  it('parses booleans and hop counts', () => {
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('2')).toBe(2);
    expect(parseTrustProxy(' 0 ')).toBe(0);
  });

  it('passes subnet lists through', () => {
    expect(parseTrustProxy('loopback, 10.0.0.0/8')).toBe(
      'loopback, 10.0.0.0/8',
    );
  });
});
