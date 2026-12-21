/**
 * Validates the environment once, at startup (ConfigModule's `validate` hook).
 * A missing secret or a typo in a number fails the boot with one clear message
 * instead of surfacing as a 500 on the first request that needs it.
 *
 * Deliberately free of @nestjs/config imports so it can be unit-tested under Jest.
 * The variables are documented in apps/api/.env.example.
 */

const REQUIRED = ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const;

/** Integer settings and their defaults. The validated value always wins over process.env in ConfigService. */
const POSITIVE_INTS = {
  PORT: 4000,
  /** Readings per 24h on the app's shared (free) key. */
  DAILY_READING_LIMIT: 3,
  /** Readings per 24h with the user's own key. */
  OWN_KEY_DAILY_LIMIT: 100,
} as const;

/** Integer settings where 0 is meaningful ("off"). */
const NON_NEGATIVE_INTS = {
  /** Guest sessions (one reading each, no account) that may start per 24h across everyone; 0 turns guest mode off. */
  GUEST_DAILY_CAP: 100,
} as const;

const ENUMS: Record<string, readonly string[]> = {
  REGISTRATION_MODE: ['open', 'invite'],
  NODE_ENV: ['development', 'test', 'production'],
};

/** Same rule SecretBox enforces, checked at boot instead of on first use. */
const MIN_LENGTH: Record<string, number> = {
  KEY_ENCRYPTION_SECRET: 16,
};

/** `.env` files often keep optional variables as `KEY=""`; treat that as "not set". */
const isSet = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

export function validateEnv(raw: Record<string, unknown>): Record<string, unknown> {
  const errors: string[] = [];
  const out: Record<string, unknown> = { ...raw };

  for (const key of REQUIRED) {
    if (!isSet(raw[key])) errors.push(`${key} is required`);
  }

  for (const [key, fallback] of Object.entries(POSITIVE_INTS)) {
    const v = raw[key];
    if (!isSet(v)) {
      out[key] = fallback;
      continue;
    }
    if (!/^\d+$/.test(v.trim()) || Number(v) < 1) errors.push(`${key} must be a positive integer, got "${v}"`);
    else out[key] = Number(v);
  }

  for (const [key, fallback] of Object.entries(NON_NEGATIVE_INTS)) {
    const v = raw[key];
    if (!isSet(v)) {
      out[key] = fallback;
      continue;
    }
    if (!/^\d+$/.test(v.trim())) errors.push(`${key} must be a non-negative integer, got "${v}"`);
    else out[key] = Number(v);
  }

  for (const [key, allowed] of Object.entries(ENUMS)) {
    const v = raw[key];
    if (isSet(v) && !allowed.includes(v.trim())) errors.push(`${key} must be one of ${allowed.join(', ')}, got "${v}"`);
  }

  for (const [key, min] of Object.entries(MIN_LENGTH)) {
    const v = raw[key];
    if (isSet(v) && v.length < min) errors.push(`${key} must be at least ${min} characters`);
  }

  if (errors.length) throw new Error(`Invalid environment:\n  - ${errors.join('\n  - ')}`);
  return out;
}
