import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';

type Tx = Prisma.TransactionClient;

@Injectable()
export class InvitesService {
  constructor(private readonly prisma: PrismaService) {}

  create(opts: { maxUses?: number; expiresInDays?: number; note?: string; createdById?: string }) {
    return this.prisma.invite.create({
      data: {
        token: randomBytes(18).toString('base64url'),
        maxUses: opts.maxUses ?? 1,
        expiresAt: opts.expiresInDays
          ? new Date(Date.now() + opts.expiresInDays * 86_400_000)
          : null,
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
