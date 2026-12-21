import type { ConfigService } from '@nestjs/config';

// The generated Prisma client can't load under Jest; the service only needs the type.
jest.mock('../../infrastructure/database/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../keys/keys.service', () => ({ KeysService: class {} }));
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import type { KeysService } from '../keys/keys.service';
import { GUEST_READING_LIMIT, ReadingLimitsService } from './reading-limits.service';

function setup(role: 'USER' | 'GUEST', readings: number) {
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue({ role }) },
    reading: { count: jest.fn().mockResolvedValue(readings) },
  } as unknown as PrismaService;
  const keys = { ownKeyFor: jest.fn().mockResolvedValue(null) } as unknown as KeysService;
  const config = {
    getOrThrow: (k: string) => ({ DAILY_READING_LIMIT: 3, OWN_KEY_DAILY_LIMIT: 100 })[k],
  } as unknown as ConfigService;
  return new ReadingLimitsService(prisma, keys, config);
}

describe('ReadingLimitsService', () => {
  it('gives a guest one reading in all', async () => {
    await expect(setup('GUEST', 0).usage('g')).resolves.toEqual({ used: 0, limit: GUEST_READING_LIMIT, ownKey: null });
  });

  it('tells a guest who used their reading to sign up', async () => {
    const limits = setup('GUEST', 1);
    await expect(limits.assertWithinLimit('g', limits['prisma'])).rejects.toMatchObject({
      status: 429,
      message: expect.stringMatching(/Зареєструйтесь|Sign up/),
    });
  });

  it('keeps the daily shared-key limit for members', async () => {
    await expect(setup('USER', 2).usage('u')).resolves.toEqual({ used: 2, limit: 3, ownKey: null });
  });
});
