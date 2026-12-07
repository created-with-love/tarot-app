import type { Prisma } from '../../generated/prisma/client';

/**
 * A Prisma client bound to an open transaction (the `tx` argument of `$transaction`).
 * Methods that accept it can run either on their own or as part of a caller's transaction.
 */
export type Tx = Prisma.TransactionClient;
