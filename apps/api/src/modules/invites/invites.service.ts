import { randomBytes } from 'node:crypto';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { Tx } from '../../infrastructure/database/transaction';

const BOOTSTRAP_NOTE = 'bootstrap';
const DAY_MS = 86_400_000;

export interface CreateInviteOptions {
  maxUses?: number;
  expiresInDays?: number;
  note?: string;
  createdById?: string;
}

@Injectable()
export class InvitesService implements OnApplicationBootstrap {
  private readonly log = new Logger(InvitesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /**
   * While nobody has registered yet, make sure a first invite exists and print it
   * to the logs (Render → Logs). The first person to use it becomes ADMIN.
   */
  async onApplicationBootstrap() {
    if ((await this.prisma.user.count()) > 0) return;
    const inv =
      (await this.prisma.invite.findFirst({ where: { note: BOOTSTRAP_NOTE, usedCount: 0 } })) ??
      (await this.create({ note: BOOTSTRAP_NOTE }));
    const base = this.config.get<string>('APP_URL') ?? '';
    this.log.warn(`FIRST INVITE (becomes admin): ${base}/invite/${inv.token}`);
  }

  create(opts: CreateInviteOptions) {
    return this.prisma.invite.create({
      data: {
        token: randomBytes(18).toString('base64url'),
        maxUses: opts.maxUses ?? 1,
        expiresAt: opts.expiresInDays ? new Date(Date.now() + opts.expiresInDays * DAY_MS) : null,
        note: opts.note,
        createdById: opts.createdById,
      },
    });
  }

  async isValid(token: string) {
    const inv = await this.prisma.invite.findUnique({ where: { token } });
    return !!inv && inv.usedCount < inv.maxUses && (!inv.expiresAt || inv.expiresAt > new Date());
  }

  /**
   * Atomically uses one slot of the invite. Returns the invite or null.
   * The conditional updateMany prevents two parallel sign-ups from
   * over-using a single-use link.
   */
  async consume(token: string, tx: Tx = this.prisma) {
    const inv = await tx.invite.findUnique({ where: { token } });
    if (!inv || (inv.expiresAt && inv.expiresAt <= new Date())) return null;
    const { count } = await tx.invite.updateMany({
      where: { id: inv.id, usedCount: { lt: inv.maxUses } },
      data: { usedCount: { increment: 1 } },
    });
    return count === 1 ? inv : null;
  }
}
