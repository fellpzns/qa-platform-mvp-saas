import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantMembershipGuard } from './tenant-membership.guard';
import { PrismaService } from '../../prisma/prisma.service';
import { TENANT_ROLE_KEY } from '../decorators';

function context(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => function handler() {},
    getClass: () => class Sample {},
  } as unknown as ExecutionContext;
}

describe('TenantMembershipGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() } as unknown as Reflector;
  const tx = { tenantMembership: { findUnique: jest.fn() } };
  const prisma = {
    withTenantContext: jest.fn((_tenantId: string, fn: (client: typeof tx) => unknown) => fn(tx)),
  } as unknown as PrismaService;
  const guard = new TenantMembershipGuard(reflector, prisma);

  beforeEach(() => {
    jest.clearAllMocks();
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue('ADMIN');
  });

  it('rejects a session without an active organization', async () => {
    await expect(guard.canActivate(context({ user: { id: 'u' } }))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects a user who is not a member of the active tenant', async () => {
    tx.tenantMembership.findUnique.mockResolvedValueOnce(null);
    await expect(
      guard.canActivate(context({ user: { id: 'u' }, activeTenantId: 'tenant-1' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.withTenantContext).toHaveBeenCalledWith('tenant-1', expect.any(Function));
  });

  it('rejects a member below the required role and allows an owner', async () => {
    tx.tenantMembership.findUnique.mockResolvedValueOnce({ role: 'MEMBER' });
    await expect(
      guard.canActivate(context({ user: { id: 'u' }, activeTenantId: 'tenant-1' })),
    ).rejects.toBeInstanceOf(ForbiddenException);

    tx.tenantMembership.findUnique.mockResolvedValueOnce({ role: 'OWNER' });
    const req: Record<string, unknown> = { user: { id: 'u' }, activeTenantId: 'tenant-1' };
    await expect(guard.canActivate(context(req))).resolves.toBe(true);
    expect(req.tenantRole).toBe('OWNER');
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(TENANT_ROLE_KEY, expect.any(Array));
  });
});
