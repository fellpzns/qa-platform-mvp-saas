import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { sha256 } from '../common/crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MembersService } from './members.service';

const TENANT = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ACTOR = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const TARGET = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PROJECT = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

function harness() {
  const tx = {
    user: { findUnique: jest.fn() },
    tenantMembership: {
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    tenantInvitation: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn(async ({ data }: { data: { tokenHash: string } }) => ({
        id: 'invite-1',
        ...data,
      })),
    },
    project: { findUnique: jest.fn() },
    projectMembership: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
  };
  const prisma = {
    withTenantContext: jest.fn((_tenantId: string, fn: (client: typeof tx) => unknown) => fn(tx)),
  } as unknown as PrismaService;
  const audit = { write: jest.fn() } as unknown as AuditService;
  const service = new MembersService(prisma, audit);
  return { service, tx, prisma };
}

describe('MembersService owner boundary', () => {
  it('stores only the invite token hash and returns the same shape for new and existing emails', async () => {
    const created = harness();
    created.tx.user.findUnique.mockResolvedValue(null);
    const fresh = await created.service.invite(TENANT, ACTOR, 'ADMIN', {
      email: 'nova@test.dev',
      name: 'Nova',
    });

    const existing = harness();
    existing.tx.user.findUnique.mockResolvedValue({ id: TARGET });
    existing.tx.tenantMembership.findUnique.mockResolvedValue(null);
    const linked = await existing.service.invite(TENANT, ACTOR, 'OWNER', {
      email: 'ada@test.dev',
      role: 'ADMIN',
    });

    expect(Object.keys(fresh).sort()).toEqual(Object.keys(linked).sort());
    expect(fresh).not.toHaveProperty('temporaryPassword');
    expect(fresh).not.toHaveProperty('created');
    expect(fresh).not.toHaveProperty('user');
    const createCall = created.tx.tenantInvitation.create.mock.calls[0]?.[0] as
      | { data: { tokenHash: string } }
      | undefined;
    expect(createCall).toBeDefined();
    expect(createCall?.data.tokenHash).toBe(sha256(fresh.inviteToken));
    expect(createCall?.data.tokenHash).not.toBe(fresh.inviteToken);
    expect(JSON.stringify(createCall)).not.toContain(fresh.inviteToken);
  });

  it('rejects an admin inviting someone as owner', async () => {
    const { service, prisma } = harness();
    await expect(
      service.invite(TENANT, ACTOR, 'ADMIN', { email: 'nova@test.dev', role: 'OWNER' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.withTenantContext).not.toHaveBeenCalled();
  });

  it('rejects admin self-promotion, owner demotion, owner modification, and owner removal', async () => {
    const promote = harness();
    promote.tx.tenantMembership.findUnique.mockResolvedValue({ role: 'ADMIN' });
    await expect(
      promote.service.updateRole(TENANT, ACTOR, 'ADMIN', ACTOR, 'OWNER'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const demote = harness();
    demote.tx.tenantMembership.findUnique.mockResolvedValue({ role: 'OWNER' });
    await expect(
      demote.service.updateRole(TENANT, ACTOR, 'ADMIN', TARGET, 'MEMBER'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const modify = harness();
    modify.tx.tenantMembership.findUnique.mockResolvedValue({ role: 'OWNER' });
    await expect(
      modify.service.updateRole(TENANT, ACTOR, 'ADMIN', TARGET, 'OWNER'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const remove = harness();
    remove.tx.tenantMembership.findUnique.mockResolvedValue({ role: 'OWNER' });
    await expect(remove.service.remove(TENANT, ACTOR, 'ADMIN', TARGET)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(remove.tx.tenantMembership.delete).not.toHaveBeenCalled();
    expect(remove.tx.$queryRaw).not.toHaveBeenCalled();
  });

  it('rejects an admin changing an owner project assignment', async () => {
    const assign = harness();
    assign.tx.tenantMembership.findUnique.mockResolvedValue({ role: 'OWNER' });
    await expect(
      assign.service.assignProject(TENANT, ACTOR, 'ADMIN', TARGET, PROJECT, 'QA'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const revoke = harness();
    revoke.tx.tenantMembership.findUnique.mockResolvedValue({ role: 'OWNER' });
    await expect(
      revoke.service.revokeProject(TENANT, ACTOR, 'ADMIN', TARGET, PROJECT),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(revoke.tx.projectMembership.delete).not.toHaveBeenCalled();
  });

  it('locks owner rows with FOR UPDATE and keeps the last owner', async () => {
    const blocked = harness();
    blocked.tx.tenantMembership.findUnique.mockResolvedValue({ role: 'OWNER' });
    blocked.tx.$queryRaw.mockResolvedValue([{ id: TARGET }]);
    await expect(
      blocked.service.updateRole(TENANT, ACTOR, 'OWNER', TARGET, 'MEMBER'),
    ).rejects.toBeInstanceOf(BadRequestException);
    const sql = (blocked.tx.$queryRaw.mock.calls[0][0] as TemplateStringsArray).join(' ');
    expect(sql).toContain('FOR UPDATE');
    expect(blocked.tx.tenantMembership.update).not.toHaveBeenCalled();

    const allowed = harness();
    allowed.tx.tenantMembership.findUnique.mockResolvedValue({ role: 'OWNER' });
    allowed.tx.$queryRaw.mockResolvedValue([{ id: ACTOR }, { id: TARGET }]);
    allowed.tx.tenantMembership.update.mockResolvedValue({ role: 'ADMIN' });
    await expect(
      allowed.service.updateRole(TENANT, ACTOR, 'OWNER', TARGET, 'ADMIN'),
    ).resolves.toEqual({ userId: TARGET, role: 'ADMIN' });
  });

  it('still rejects a duplicate member without changing the invite response keys', async () => {
    const { service, tx } = harness();
    tx.user.findUnique.mockResolvedValue({ id: TARGET });
    tx.tenantMembership.findUnique.mockResolvedValue({ role: 'MEMBER' });
    await expect(
      service.invite(TENANT, ACTOR, 'ADMIN', { email: 'ada@test.dev' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.tenantInvitation.create).not.toHaveBeenCalled();
  });
});
