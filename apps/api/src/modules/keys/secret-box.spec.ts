import { SecretBox } from './secret-box';

describe('SecretBox', () => {
  const box = new SecretBox('a-very-long-test-secret');

  it('round-trips a value', () => {
    const enc = box.encrypt('sk-test-123');
    expect(enc).not.toContain('sk-test-123');
    expect(box.decrypt(enc)).toBe('sk-test-123');
  });

  it('uses a fresh IV each time', () => {
    expect(box.encrypt('same')).not.toBe(box.encrypt('same'));
  });

  it('rejects tampered data and a wrong secret', () => {
    const enc = box.encrypt('secret');
    const parts = enc.split(':');
    parts[3] = Buffer.from('tampered').toString('base64');
    expect(() => box.decrypt(parts.join(':'))).toThrow();
    expect(() => new SecretBox('another-long-secret!!').decrypt(enc)).toThrow();
  });

  it('refuses a short secret', () => {
    expect(() => new SecretBox('short')).toThrow();
  });
});
