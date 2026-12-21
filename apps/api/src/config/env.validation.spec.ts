import { validateEnv } from './env.validation';

const base = {
  DATABASE_URL: 'postgresql://localhost/tarot',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
};

describe('validateEnv', () => {
  it('accepts a minimal valid environment', () => {
    expect(validateEnv(base)).toMatchObject(base);
  });

  it('lists every missing required variable at once', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL is required[\s\S]*JWT_ACCESS_SECRET[\s\S]*JWT_REFRESH_SECRET/);
  });

  it('coerces numbers and fills in defaults for unset or empty ones', () => {
    const env = validateEnv({ ...base, PORT: '8080', DAILY_READING_LIMIT: '' });
    expect(env.PORT).toBe(8080);
    expect(env.DAILY_READING_LIMIT).toBe(3);
    expect(env.OWN_KEY_DAILY_LIMIT).toBe(100);
    expect(env.GUEST_DAILY_CAP).toBe(100);
  });

  it('accepts 0 for GUEST_DAILY_CAP (guest mode off)', () => {
    expect(validateEnv({ ...base, GUEST_DAILY_CAP: '0' }).GUEST_DAILY_CAP).toBe(0);
  });

  it.each([
    [{ DAILY_READING_LIMIT: 'three' }, /DAILY_READING_LIMIT must be a positive integer/],
    [{ OWN_KEY_DAILY_LIMIT: '0' }, /OWN_KEY_DAILY_LIMIT must be a positive integer/],
    [{ GUEST_DAILY_CAP: '-1' }, /GUEST_DAILY_CAP must be a non-negative integer/],
    [{ REGISTRATION_MODE: 'closed' }, /REGISTRATION_MODE must be one of open, invite/],
    [{ KEY_ENCRYPTION_SECRET: 'short' }, /KEY_ENCRYPTION_SECRET must be at least 16/],
  ])('rejects %o', (extra, message) => {
    expect(() => validateEnv({ ...base, ...extra })).toThrow(message);
  });

  it('treats empty optional strings as unset', () => {
    expect(() => validateEnv({ ...base, REGISTRATION_MODE: '', KEY_ENCRYPTION_SECRET: '' })).not.toThrow();
  });
});
