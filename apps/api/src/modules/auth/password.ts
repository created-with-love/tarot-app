import * as argon2 from 'argon2';

/**
 * OWASP's minimum for argon2id (19 MiB, 2 passes). The library default (64 MiB)
 * could exhaust the 512 MB free instance under a burst of sign-ins.
 * Existing hashes keep verifying: their parameters are stored in the hash.
 */
const ARGON2_OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (password: string) => argon2.hash(password, ARGON2_OPTIONS);

export const verifyPassword = (hash: string, password: string) => argon2.verify(hash, password);
