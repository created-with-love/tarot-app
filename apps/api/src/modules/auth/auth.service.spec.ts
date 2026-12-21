import type { ConfigService } from '@nestjs/config';

// The real classes pull in @nestjs/config (ESM-only) or the generated Prisma client, which Jest can't load.
jest.mock('../../infrastructure/database/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../invites/invites.service', () => ({ InvitesService: class {} }));
jest.mock('./turnstile.service', () => ({ TurnstileService: class {} }));
jest.mock('./google-identity.service', () => ({ GoogleIdentityService: class {} }));
jest.mock('./password', () => ({ hashPassword: jest.fn().mockResolvedValue('hash'), verifyPassword: jest.fn() }));
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import type { InvitesService } from '../invites/invites.service';
import { AuthService } from './auth.service';
import type { GoogleIdentityService } from './google-identity.service';
import type { TokensService } from './tokens.service';
import type { TurnstileService } from './turnstile.service';

type Role = 'USER' | 'ADMIN' | 'GUEST';

/** A tiny in-memory stand-in for the parts of Prisma AuthService touches. */
function setup(env: { REGISTRATION_MODE?: string; GUEST_DAILY_CAP?: number } = {}) {
  const users: { id: string; email: string; role: Role; createdAt: Date }[] = [];
  const readings: { id: string; userId: string }[] = [];
  const tx = {
    $executeRaw: jest.fn(),
    user: {
      count: jest.fn(
        ({ where }: { where?: { role?: Role | { not: Role }; createdAt?: { gte: Date } } } = {}) =>
          users.filter((u) => {
            const r = where?.role;
            if (typeof r === 'string' && u.role !== r) return false;
            if (r && typeof r === 'object' && u.role === r.not) return false;
            if (where?.createdAt && u.createdAt < where.createdAt.gte) return false;
            return true;
          }).length,
      ),
      deleteMany: jest.fn(),
      findUnique: jest.fn(
        ({ where }: { where: { email?: string } }) => users.find((u) => u.email === where.email) ?? null,
      ),
      findFirst: jest.fn(
        ({ where }: { where: { id: string; role: Role } }) =>
          users.find((u) => u.id === where.id && u.role === where.role) ?? null,
      ),
      create: jest.fn(({ data }: { data: { email: string; role?: Role } }) => {
        const u = { id: `u${users.length + 1}`, email: data.email, role: data.role ?? 'USER', createdAt: new Date() };
        users.push(u);
        return { ...u, tokenVersion: 0 };
      }),
      delete: jest.fn(({ where }: { where: { id: string } }) =>
        users.splice(
          users.findIndex((u) => u.id === where.id),
          1,
        ),
      ),
    },
    reading: {
      updateMany: jest.fn(({ where, data }: { where: { userId: string }; data: { userId: string } }) => {
        for (const r of readings) if (r.userId === where.userId) r.userId = data.userId;
      }),
    },
  };
  const prisma = { ...tx, $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) } as unknown as PrismaService;
  const tokens = {
    issue: jest.fn().mockResolvedValue({ access: 'acc', refresh: 'ref' }),
    issueGuestClaim: jest.fn().mockResolvedValue('claim'),
  } as unknown as TokensService;
  const turnstile = { verify: jest.fn() } as unknown as TurnstileService;
  const config = {
    get: (key: string) => ({ REGISTRATION_MODE: 'open', GUEST_DAILY_CAP: 5, ...env })[key as keyof typeof env],
  } as unknown as ConfigService;
  const invites = { consume: jest.fn() } as unknown as InvitesService;
  const auth = new AuthService(prisma, tokens, invites, turnstile, {} as GoogleIdentityService, config);
  return { auth, users, readings };
}

const register = { email: 'olena@example.com', password: 'moonlight123', name: 'Олена' };

describe('AuthService guest sessions', () => {
  it('starts a guest with an unusable address and a claim on their readings', async () => {
    const { auth, users } = setup();
    await expect(auth.guest(undefined)).resolves.toEqual({ access: 'acc', refresh: 'ref', claim: 'claim' });
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ role: 'GUEST', email: expect.stringMatching(/@guest\.arcana\.invalid$/) });
  });

  it('resumes the guest this browser already is, without counting a new one', async () => {
    const { auth, users } = setup({ GUEST_DAILY_CAP: 1 });
    await auth.guest(undefined);
    await expect(auth.guest(undefined, undefined, users[0].id)).resolves.toMatchObject({ claim: 'claim' });
    expect(users).toHaveLength(1);
  });

  it('stops starting guests once the daily cap is reached', async () => {
    const { auth } = setup({ GUEST_DAILY_CAP: 2 });
    await auth.guest(undefined);
    await auth.guest(undefined);
    await expect(auth.guest(undefined)).rejects.toMatchObject({ status: 429 });
  });

  it('is off with invite-only registration or a cap of 0', async () => {
    expect(setup({ REGISTRATION_MODE: 'invite' }).auth.guestMode).toBe(false);
    expect(setup({ GUEST_DAILY_CAP: 0 }).auth.guestMode).toBe(false);
    await expect(setup({ GUEST_DAILY_CAP: 0 }).auth.guest(undefined)).rejects.toMatchObject({ status: 403 });
  });

  it('never makes a guest the first admin', async () => {
    const { auth, users } = setup();
    await auth.guest(undefined);
    await auth.register(register);
    expect(users.find((u) => u.email === register.email)?.role).toBe('ADMIN');
  });

  it('moves the guest’s reading into the new account and deletes the guest', async () => {
    const { auth, users, readings } = setup();
    await auth.guest(undefined);
    const guestId = users[0].id;
    readings.push({ id: 'r1', userId: guestId });

    await auth.register(register, undefined, guestId);

    const member = users.find((u) => u.email === register.email)!;
    expect(readings).toEqual([{ id: 'r1', userId: member.id }]);
    expect(users.map((u) => u.id)).toEqual([member.id]);
  });

  it('ignores a claim on someone who is not a guest', async () => {
    const { auth, users, readings } = setup();
    await auth.register({ ...register, email: 'first@example.com' });
    const otherId = users[0].id;
    readings.push({ id: 'r1', userId: otherId });

    await auth.register(register, undefined, otherId);

    expect(readings).toEqual([{ id: 'r1', userId: otherId }]);
    expect(users).toHaveLength(2);
  });

  it('refuses to register a guest address', async () => {
    const { auth } = setup();
    await expect(auth.register({ ...register, email: 'guest-x@guest.arcana.invalid' })).rejects.toMatchObject({
      status: 403,
    });
  });
});
