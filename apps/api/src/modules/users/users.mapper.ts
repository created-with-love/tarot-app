import type { PublicUser } from '@tarot/shared';
import type { User } from '../../generated/prisma/client';

/** The user as the web app sees it: no password hash, Google id, token version or API keys. */
export function toPublicUser(u: User): PublicUser {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    birthDate: u.birthDate ? u.birthDate.toISOString().slice(0, 10) : null,
    birthTime: u.birthTime,
    zodiacSign: u.zodiacSign,
    role: u.role,
    onboarded: !!u.onboardedAt,
  };
}
