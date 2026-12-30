import type { MessageEvent } from '@nestjs/common';
import type { ReadingStreamEvent } from '@tarot/shared';
import type { AuthUser } from '../auth/auth-user';
import type { ReadingGenerationService } from './reading-generation.service';
import { ReadingsController } from './readings.controller';

// The generated Prisma client can't load under Jest; the controller only needs the type.
jest.mock('../../infrastructure/database/prisma.service', () => ({ PrismaService: class {} }));

type Emit = (event: ReadingStreamEvent) => void;

function open() {
  let emit!: Emit;
  let finish!: () => void;
  const stream = (_user: string, _id: string, e: Emit) => {
    emit = e;
    return new Promise<void>((resolve) => (finish = resolve));
  };
  const generation = { stream } as unknown as ReadingGenerationService;
  const controller = new ReadingsController(null!, null!, generation, null!);
  const events: MessageEvent[] = [];
  const subscription = controller.stream({ id: 'u1' } as AuthUser, 'r1').subscribe((e) => events.push(e));
  return { events, subscription, emit: (e: ReadingStreamEvent) => emit(e), finish: () => finish() };
}

describe('ReadingsController.stream', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  // Regression: a proxy dropped the connection after 30 s without data and the page waited forever.
  it('never stays silent for long while the model is thinking', async () => {
    const { events, emit, finish } = open();
    await jest.advanceTimersByTimeAsync(45_000);
    expect(events.length).toBeGreaterThanOrEqual(3);
    // A named event: web clients that don't know it never see it. Without data browsers drop it.
    for (const e of events) expect(e).toEqual({ type: 'ping', data: expect.stringMatching(/.+/) });

    emit({ type: 'delta', text: 'Так' });
    expect(events.at(-1)).toEqual({ data: { type: 'delta', text: 'Так' } });
    finish();
    await jest.advanceTimersByTimeAsync(0);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('stops the signals when the client leaves', () => {
    const { subscription } = open();
    subscription.unsubscribe();
    expect(jest.getTimerCount()).toBe(0);
  });
});
