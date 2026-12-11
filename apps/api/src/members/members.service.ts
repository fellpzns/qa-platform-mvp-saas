import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProjectRole, TenantRole } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { isUuid, randomToken, sha256 } from '../common/crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { InviteMemberInput } from './schemas';

const LAST_OWNER = 'Não é possível remover ou rebaixar o último owner da organização';
const OWNER_ONLY = 'Apenas um owner pode gerenciar o papel de owner';
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type InviteResult = {
  email: string;
  role: TenantRole;
  expiresAt: Date;
  inviteToken?: string;
};

/** Raw invite tokens stay out of production responses, even if the dev flag is set. */
export function shouldExposeInviteToken(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV === 'production') return false;
  return env.EXPOSE_INVITE_TOKEN_FOR_DEV === 'true';
}

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(tenantId: string) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const memberships = await tx.tenantMembership.findMany({
        where: { tenantId },
        include: { user: true },
        orderBy: { user: { name: 'asc' } },
      });
      const links = await tx.projectMembership.findMany({
        where: { tenantId },
        include: { project: true },
      });
      return memberships.map((membership) => ({
        userId: membership.userId,
        name: membership.user.name,
        email: membership.user.email,
        role: membership.role,
        projects: links
          .filter((link) => link.userId === membership.userId)
          .map((link) => ({
            projectId: link.projectId,
            code: link.project.code,
            name: link.project.name,
            role: link.role,
          }))
          .sort((a, b) => a.code.localeCompare(b.code)),
      }));
    });
  }

  async invite(
    tenantId: string,
    actorUserId: string,
    actorRole: TenantRole,
    input: InviteMemberInput,
  ): Promise<InviteResult> {
    const role = input.role ?? 'MEMBER';
    this.assertCanManageOwner(actorRole, role);
    const inviteToken = randomToken();
    const tokenHash = sha256(inviteToken);
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const existingUser = await tx.user.findUnique({ where: { email: input.email } });
      if (existingUser) {
        const already = await tx.tenantMembership.findUnique({
          where: { tenantId_userId: { tenantId, userId: existingUser.id } },
        });
        if (already) throw new ConflictException('Este usuário já é membro desta organização');
      }

      await tx.tenantInvitation.updateMany({
        where: { tenantId, email: input.email, acceptedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      const invitation = await tx.tenantInvitation.create({
        data: {
          tenantId,
          email: input.email,
          name: input.name?.trim() || null,
          role,
          tokenHash,
          projectAssignments: input.projects
            ? (input.projects as Prisma.InputJsonValue)
            : Prisma.DbNull,
          expiresAt,
          invitedById: actorUserId,
        },
      });
      await this.audit.write(tx, {
        tenantId,
        actorUserId,
        action: 'member.invited',
        resourceType: 'tenant_invitation',
        resourceId: invitation.id,
        payload: { email: input.email, role },
      });

      const result: InviteResult = { email: input.email, role, expiresAt };
      if (shouldExposeInviteToken()) result.inviteToken = inviteToken;
      return result;
    });
  }

  async updateRole(
    tenantId: string,
    actorUserId: string,
    actorRole: TenantRole,
    userId: string,
    role: TenantRole,
  ) {
    this.assertUuid(userId, 'Membro não encontrado');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (!membership) throw new NotFoundException('Membro não encontrado');
      this.assertCanManageOwner(actorRole, membership.role);
      this.assertCanManageOwner(actorRole, role);
      if (membership.role === 'OWNER' && role !== 'OWNER') {
        await this.assertNotLastOwner(tx, tenantId);
      }
      await tx.tenantMembership.update({
        where: { tenantId_userId: { tenantId, userId } },
        data: { role },
      });
      await this.audit.write(tx, {
        tenantId,
        actorUserId,
        action: 'member.role_changed',
        resourceType: 'user',
        resourceId: userId,
        payload: { from: membership.role, to: role },
      });
      return { userId, role };
    });
  }

  async assignProject(
    tenantId: string,
    actorUserId: string,
    actorRole: TenantRole,
    userId: string,
    projectId: string,
    role: ProjectRole,
  ) {
    this.assertUuid(userId, 'Membro não encontrado');
    this.assertUuid(projectId, 'Projeto não encontrado');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (!membership) throw new NotFoundException('Membro não encontrado');
      this.assertCanManageOwner(actorRole, membership.role);
      const project = await tx.project.findUnique({ where: { id: projectId } });
      if (!project) throw new NotFoundException('Projeto não encontrado');

      const previous = await tx.projectMembership.findUnique({
        where: { tenantId_projectId_userId: { tenantId, projectId, userId } },
      });
      const link = await tx.projectMembership.upsert({
        where: { tenantId_projectId_userId: { tenantId, projectId, userId } },
        update: { role },
        create: { userId, projectId, tenantId, role },
      });
      await this.audit.write(tx, {
        tenantId,
        actorUserId,
        action: 'project_membership.assigned',
        resourceType: 'project_membership',
        resourceId: link.id,
        payload: {
          userId,
          projectId,
          projectCode: project.code,
          from: previous?.role ?? null,
          to: role,
        },
      });
      return { userId, projectId, role };
    });
  }

  async revokeProject(
    tenantId: string,
    actorUserId: string,
    actorRole: TenantRole,
    userId: string,
    projectId: string,
  ) {
    this.assertUuid(userId, 'Membro não encontrado');
    this.assertUuid(projectId, 'Projeto não encontrado');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (!membership) throw new NotFoundException('Membro não encontrado');
      this.assertCanManageOwner(actorRole, membership.role);
      const project = await tx.project.findUnique({ where: { id: projectId } });
      if (!project) throw new NotFoundException('Projeto não encontrado');
      const link = await tx.projectMembership.findUnique({
        where: { tenantId_projectId_userId: { tenantId, projectId, userId } },
      });
      if (!link) throw new NotFoundException('Acesso ao projeto não encontrado');
      await tx.projectMembership.delete({ where: { id: link.id } });
      await this.audit.write(tx, {
        tenantId,
        actorUserId,
        action: 'project_membership.revoked',
        resourceType: 'project_membership',
        resourceId: link.id,
        payload: { userId, projectId, projectCode: project.code, role: link.role },
      });
      return { ok: true };
    });
  }

  async remove(tenantId: string, actorUserId: string, actorRole: TenantRole, userId: string) {
    this.assertUuid(userId, 'Membro não encontrado');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (!membership) throw new NotFoundException('Membro não encontrado');
      this.assertCanManageOwner(actorRole, membership.role);
      if (membership.role === 'OWNER') await this.assertNotLastOwner(tx, tenantId);
      await tx.projectMembership.deleteMany({ where: { userId, tenantId } });
      await tx.tenantMembership.delete({
        where: { tenantId_userId: { tenantId, userId } },
      });
      await this.audit.write(tx, {
        tenantId,
        actorUserId,
        action: 'member.removed',
        resourceType: 'user',
        resourceId: userId,
        payload: { role: membership.role },
      });
      return { ok: true };
    });
  }

  private assertCanManageOwner(actorRole: TenantRole, role: TenantRole): void {
    if (role === 'OWNER' && actorRole !== 'OWNER') {
      throw new ForbiddenException(OWNER_ONLY);
    }
  }

  private async assertNotLastOwner(tx: Prisma.TransactionClient, tenantId: string): Promise<void> {
    const owners = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM tenant_memberships
      WHERE tenant_id = ${tenantId}::uuid
        AND role::text = 'OWNER'
      FOR UPDATE
    `;
    if (owners.length <= 1) throw new BadRequestException(LAST_OWNER);
  }

  private assertUuid(value: string, message: string): void {
    if (!isUuid(value)) throw new NotFoundException(message);
  }
}
