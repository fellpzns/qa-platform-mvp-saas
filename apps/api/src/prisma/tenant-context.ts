import { tenantIdSchema } from '@qa/shared';
import { Prisma, PrismaClient } from '@prisma/client';

const TRANSACTION_OPTIONS = {
  maxWait: 10_000,
  timeout: 20_000,
} as const;

/**
 * Runs `fn` inside a transaction whose local GUC `app.current_tenant_id` is set
 * with `set_config(..., true)` (SET LOCAL). The setting dies with the transaction,
 * so a later checkout of the same pooled connection cannot see the previous tenant.
 */
export async function withTenantContext<T>(
  prisma: PrismaClient,
  tenantId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const parsed = tenantIdSchema.parse(tenantId);
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${parsed}, true)`;
    return fn(tx);
  }, TRANSACTION_OPTIONS);
}

/**
 * Lets a user read their own tenant_memberships rows across organizations.
 * The extra SELECT policy stays fail-closed unless app.current_user_id is set.
 */
export async function withUserContext<T>(
  prisma: PrismaClient,
  userId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const parsed = tenantIdSchema.parse(userId);
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_user_id', ${parsed}, true)`;
    return fn(tx);
  }, TRANSACTION_OPTIONS);
}
