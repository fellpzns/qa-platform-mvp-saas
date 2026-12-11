import { createHash } from 'crypto';
import { SessionService } from './session.service';
import { PrismaService } from '../prisma/prisma.service';

describe('SessionService', () => {
  const created: { data: { tokenHash: string; csrfToken: string } }[] = [];
  const updates: unknown[] = [];
  const prisma = {
    session: {
      create: jest.fn(async ({ data }: { data: { tokenHash: string; csrfToken: string } }) => {
        created.push({ data });
        return { id: 'session-1', ...data };
      }),
      updateMany: jest.fn(async (args: unknown) => {
        updates.push(args);
        return { count: 1 };
      }),
    },
  } as unknown as PrismaService;

  const service = new SessionService(prisma);

  it('stores only the sha256 of the opaque session token', async () => {
    const issued = await service.create({ userId: 'user-1', activeTenantId: 'tenant-1' });
    const stored = created[0]?.data.tokenHash;
    expect(stored).toBeDefined();
    expect(issued.token).not.toBe(stored);
    expect(stored).toBe(createHash('sha256').update(issued.token).digest('hex'));
    expect(issued.csrfToken).toBe(created[0]?.data.csrfToken);
    expect(issued.token.length).toBeGreaterThan(32);
  });

  it('revokes a session by id without keeping the raw token', async () => {
    await service.revoke('session-1');
    expect(updates[0]).toEqual({
      where: { id: 'session-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });
});
