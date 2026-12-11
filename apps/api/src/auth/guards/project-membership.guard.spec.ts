import { ExecutionContext, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ProjectMembershipGuard } from './project-membership.guard';
import { PrismaService } from '../../prisma/prisma.service';

const PROJECT = '11111111-1111-4111-8111-111111111111';

function context(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => function handler() {},
    getClass: () => class Sample {},
  } as unknown as ExecutionContext;
}

describe('ProjectMembershipGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() } as unknown as Reflector;
  const tx = {
    project: { findUnique: jest.fn() },
    tenantMembership: { findUnique: jest.fn() },
    projectMembership: { findUnique: jest.fn() },
  };
  const prisma = {
    withTenantContext: jest.fn((_tenantId: string, fn: (client: typeof tx) => unknown) => fn(tx)),
  } as unknown as PrismaService;
  const guard = new ProjectMembershipGuard(reflector, prisma);
  const req = {
    user: { id: 'user-1' },
    activeTenantId: 'tenant-1',
    params: { projectId: PROJECT },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue('QA_LEAD');
  });

  it('fails closed when a project route omits the required role', async () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValueOnce(undefined);
    await expect(guard.canActivate(context({ ...req }))).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.withTenantContext).not.toHaveBeenCalled();
  });

  it('fails closed when a project role is declared without a project id', async () => {
    await expect(
      guard.canActivate(context({ ...req, params: {} })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('skips routes that are not bound to a project', async () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValueOnce(undefined);
    await expect(guard.canActivate(context({ params: {} }))).resolves.toBe(true);
  });

  it('returns 404 when the member has no project link', async () => {
    tx.project.findUnique.mockResolvedValueOnce({ id: PROJECT });
    tx.tenantMembership.findUnique.mockResolvedValueOnce({ role: 'MEMBER' });
    tx.projectMembership.findUnique.mockResolvedValueOnce(null);
    await expect(guard.canActivate(context({ ...req }))).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns 403 when the linked role is too low and allows a qa lead', async () => {
    tx.project.findUnique.mockResolvedValueOnce({ id: PROJECT });
    tx.tenantMembership.findUnique.mockResolvedValueOnce({ role: 'MEMBER' });
    tx.projectMembership.findUnique.mockResolvedValueOnce({ role: 'VIEWER' });
    await expect(guard.canActivate(context({ ...req }))).rejects.toBeInstanceOf(ForbiddenException);

    tx.project.findUnique.mockResolvedValueOnce({ id: PROJECT });
    tx.tenantMembership.findUnique.mockResolvedValueOnce({ role: 'MEMBER' });
    tx.projectMembership.findUnique.mockResolvedValueOnce({ role: 'QA_LEAD' });
    await expect(guard.canActivate(context({ ...req }))).resolves.toBe(true);
  });

  it('lets organization admins through without a project link', async () => {
    tx.project.findUnique.mockResolvedValueOnce({ id: PROJECT });
    tx.tenantMembership.findUnique.mockResolvedValueOnce({ role: 'ADMIN' });
    tx.projectMembership.findUnique.mockResolvedValueOnce(null);
    await expect(guard.canActivate(context({ ...req }))).resolves.toBe(true);
  });
});
