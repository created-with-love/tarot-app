/**
 * Usage: pnpm --filter api invite [maxUses] [expiresInDays] [note]
 * Prints an invite link. Use APP_URL env to set the site origin.
 */
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

async function main() {
  const [maxUses = '1', days, note] = process.argv.slice(2);
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  const inv = await prisma.invite.create({
    data: {
      token: randomBytes(18).toString('base64url'),
      maxUses: Number(maxUses),
      expiresAt: days ? new Date(Date.now() + Number(days) * 86_400_000) : null,
      note,
    },
  });
  console.log(`${process.env.APP_URL ?? 'http://localhost:3000'}/invite/${inv.token}`);
  await prisma.$disconnect();
}
void main();
