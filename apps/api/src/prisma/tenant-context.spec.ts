import { PrismaClient } from '@prisma/client';
import { withTenantContext } from './tenant-context';

const TENANT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('withTenantContext', () => {
  it('rejects a tenant id that is not a uuid before touching the database', async () => {
    const prisma = {} as PrismaClient;
    await expect(withTenantContext(prisma, 'not-a-uuid', async () => 'nope')).rejects.toThrow();
  });

  it('sets the tenant GUC as transaction-local on the interactive transaction', async () => {
    const executeRaw = jest.fn().mockResolvedValue(1);
    const tx = { $executeRaw: executeRaw };
    const prisma = {
      $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaClient;

    const result = await withTenantContext(prisma, TENANT_ID, async () => 'ok');

    expect(result).toBe('ok');
    const invocation = executeRaw.mock.calls[0] as [TemplateStringsArray, string] | undefined;
    if (!invocation) {
      throw new Error('expected set_config');
    }
    const [strings, value] = invocation;
    expect(strings.join('')).toContain("set_config('app.current_tenant_id'");
    expect(strings.join('')).toContain('true');
    expect(value).toBe(TENANT_ID);
  });
});
