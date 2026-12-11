import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProjectRole, TenantRole } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { isUuid, randomToken } from '../common/crypto';
import { PasswordService } from '../auth/password.service';
import { PrismaService } from '../prisma/prisma.service';

const LAST_OWNER = 'Não é possível remover ou rebaixar o último owner da organização';

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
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
    input: { email: string; name?: string; role?: TenantRole },
  ) {
    const role = input.role ?? 'MEMBER';
    const existingUser = await this.prisma.user.findUnique({ where: { email: input.email } });
    const temporaryPassword = existingUser ? null : randomToken().slice(0, 16);
    const passwordHash = temporaryPassword ? await this.passwords.hash(temporaryPassword) : null;

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      let user = existingUser;
      let created = false;
      if (!user) {
        user = await tx.user.create({
          data: {
            email: input.email,
            name: input.name?.trim() || input.email,
            passwordHash: passwordHash!,
          },
        });
        created = true;
      }

      const already = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId: user.id } },
      });
      if (already) throw new ConflictException('Este usuário já é membro desta organização');

      await tx.tenantMembership.create({
        data: { userId: user.id, tenantId, role },
      });
      await this.audit.write(tx, {
        tenantId,
        actorUserId,
        action: 'member.invited',
        resourceType: 'user',
        resourceId: user.id,
        payload: { email: user.email, role, created },
      });

      return {
        user: { id: user.id, email: user.email, name: user.name },
        role,
        created,
        temporaryPassword,
      };
    });
  }

  async updateRole(tenantId: string, actorUserId: string, userId: string, role: TenantRole) {
    this.assertUuid(userId, 'Membro não encontrado');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (!membership) throw new NotFoundException('Membro não encontrado');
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

  async revokeProject(tenantId: string, actorUserId: string, userId: string, projectId: string) {
    this.assertUuid(userId, 'Membro não encontrado');
    this.assertUuid(projectId, 'Projeto não encontrado');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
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

  async remove(tenantId: string, actorUserId: string, userId: string) {
    this.assertUuid(userId, 'Membro não encontrado');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (!membership) throw new NotFoundException('Membro não encontrado');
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

  private async assertNotLastOwner(tx: Prisma.TransactionClient, tenantId: string): Promise<void> {
    const owners = await tx.tenantMembership.count({
      where: { tenantId, role: 'OWNER' },
    });
    if (owners <= 1) throw new BadRequestException(LAST_OWNER);
  }

  private assertUuid(value: string, message: string): void {
    if (!isUuid(value)) throw new NotFoundException(message);
  }
}
