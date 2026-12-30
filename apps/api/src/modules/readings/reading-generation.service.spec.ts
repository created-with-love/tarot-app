import type { ReadingStreamEvent } from '@tarot/shared';
import type { AiService } from '../ai/ai.service';
import type { KeysService } from '../keys/keys.service';
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import { ReadingGenerationService } from './reading-generation.service';

// The generated Prisma client can't load under Jest; the service only needs the type.
jest.mock('../../infrastructure/database/prisma.service', () => ({ PrismaService: class {} }));

const reading = (ownKey: boolean) => ({
  id: 'r1',
  userId: 'u1',
  status: 'pending',
  ownKey,
  parentId: null,
  question: 'Will it work?',
  spreadType: 'ONE_CARD',
  horizon: 'NOW',
  lang: 'en',
  createdAt: new Date(),
  cards: [],
  user: { name: '', zodiacSign: null, birthDate: null, birthTime: null },
});

function setup(ownKey: boolean, own: unknown) {
  const update = jest.fn().mockResolvedValue({});
  const prisma = {
    reading: {
      findFirst: jest.fn().mockResolvedValue(reading(ownKey)),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      update,
    },
  } as unknown as PrismaService;
  const interpret = jest.fn();
  const ai = { interpret } as unknown as AiService;
  const keys = { ownKeyFor: jest.fn().mockResolvedValue(own) } as unknown as KeysService;
  const events: ReadingStreamEvent[] = [];
  const service = new ReadingGenerationService(prisma, ai, keys);
  return { service, interpret, update, events, emit: (e: ReadingStreamEvent) => events.push(e) };
}

describe('ReadingGenerationService own-key readings', () => {
  it('fails instead of using the shared key when the own key is gone', async () => {
    const { service, interpret, update, events, emit } = setup(true, null);

    await service.stream('u1', 'r1', emit);

    expect(interpret).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { status: 'failed' } });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'error' });
    expect((events[0] as { message: string }).message).toMatch(/settings|налаштуван/);
  });

  it('uses the shared key for a shared-key reading', async () => {
    const { service, interpret, emit } = setup(false, null);
    interpret.mockImplementation(async function* () {
      yield '';
    });

    await service.stream('u1', 'r1', emit);

    expect(interpret).toHaveBeenCalledWith(expect.anything(), undefined, expect.anything(), expect.any(Function));
  });
});
