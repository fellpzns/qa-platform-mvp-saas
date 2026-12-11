import { UnauthorizedException } from '@nestjs/common';
import { PasswordService } from '../auth/password.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { InvitationsService } from './invitations.service';

const TOKEN = 'a'.repeat(32);
const TENANT = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const EMAIL = 'ada@test.dev';

function harness() {
  const invitation = {
    id: 'invite-1',
    tenantId: TENANT,
    email: EMAIL,
    name: 'Ada',
    role: 'MEMBER' as const,
    projectAssignments: null,
    expiresAt: new Date(Date.now() + 60_000),
    acceptedAt: null,
    revokedAt: null,
    tenant: { id: TENANT, name: 'Acme' },
  };
  const tx = {
    $executeRaw: jest.fn(),
    user: { findUnique: jest.fn(), create: jest.fn() },
    tenantInvitation: {
      findFirst: jest.fn().mockResolvedValue(invitation),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    tenantMembership: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn() },
    project: { findUnique: jest.fn() },
    projectMembership: { upsert: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
    withTenantContext: jest.fn(async (_tenantId: string, fn: (client: typeof tx) => unknown) => fn(tx)),
  } as unknown as PrismaService;
  const passwords = {
    verify: jest.fn(),
    hash: jest.fn(),
  } as unknown as PasswordService;
  const audit = { write: jest.fn() } as unknown as AuditService;
  const service = new InvitationsService(prisma, passwords, audit);
  return { service, tx, passwords };
}

describe('InvitationsService existing accounts', () => {
  it('rejects an existing account when there is no matching session and no current password', async () => {
    const { service, tx, passwords } = harness();
    tx.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: EMAIL,
      isActive: true,
      passwordHash: 'stored-hash',
    });
    (passwords.verify as jest.Mock).mockResolvedValue(false);

    await expect(service.accept({ token: TOKEN })).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      service.accept({ token: TOKEN, password: 'wrong-password', currentPassword: 'also-wrong' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(tx.tenantMembership.create).not.toHaveBeenCalled();
    expect(passwords.verify).toHaveBeenCalledWith('stored-hash', 'also-wrong');
  });

  it('links an existing account when the current password matches and does not replace the hash', async () => {
    const { service, tx, passwords } = harness();
    tx.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: EMAIL,
      isActive: true,
      passwordHash: 'stored-hash',
    });
    (passwords.verify as jest.Mock).mockResolvedValue(true);

    await expect(service.accept({ token: TOKEN, currentPassword: 'Password123!' })).resolves.toEqual({
      ok: true,
      email: EMAIL,
    });
    expect(passwords.hash).not.toHaveBeenCalled();
    expect(tx.user.create).not.toHaveBeenCalled();
    expect(tx.tenantMembership.create).toHaveBeenCalled();
    expect(tx.tenantInvitation.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'invite-1', acceptedAt: null, revokedAt: null }),
      }),
    );
  });

  it('links an existing account from a session for the same email without a password', async () => {
    const { service, tx, passwords } = harness();
    tx.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: EMAIL,
      isActive: true,
      passwordHash: 'stored-hash',
    });

    await expect(service.accept({ token: TOKEN, actorEmail: 'Ada@test.dev' })).resolves.toEqual({
      ok: true,
      email: EMAIL,
    });
    expect(passwords.verify).not.toHaveBeenCalled();
  });

  it('rejects a second accept when the token was already consumed', async () => {
    const { service, tx } = harness();
    tx.user.findUnique.mockResolvedValue(null);
    tx.tenantInvitation.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.accept({ token: TOKEN, password: 'Password123!' })).rejects.toThrow(
      'Convite inválido ou expirado',
    );
    expect(tx.user.create).not.toHaveBeenCalled();
  });
});
