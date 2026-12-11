import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma, ProjectRole } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { sha256 } from '../common/crypto';
import { PasswordService } from '../auth/password.service';
import { PrismaService } from '../prisma/prisma.service';

const INVALID_INVITE = 'Convite inválido ou expirado';
const PROJECT_ROLES = new Set<ProjectRole>(['QA_LEAD', 'QA', 'VIEWER']);

type PendingInvitation = Prisma.TenantInvitationGetPayload<{ include: { tenant: true } }>;

function projectAssignments(
  value: Prisma.JsonValue | null,
): Array<{ projectId: string; role: ProjectRole }> {
  if (!Array.isArray(value)) return [];
  const assignments: Array<{ projectId: string; role: ProjectRole }> = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const record = item as Record<string, Prisma.JsonValue>;
    const projectId = record.projectId;
    const role = record.role;
    if (typeof projectId !== 'string' || typeof role !== 'string') continue;
    if (!PROJECT_ROLES.has(role as ProjectRole)) continue;
    assignments.push({ projectId, role: role as ProjectRole });
  }
  return assignments;
}

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly audit: AuditService,
  ) {}

  async preview(token: string) {
    const invitation = await this.findPending(token);
    if (!invitation) throw new BadRequestException(INVALID_INVITE);
    const user = await this.prisma.user.findUnique({ where: { email: invitation.email } });
    return {
      email: invitation.email,
      name: invitation.name,
      role: invitation.role,
      tenantName: invitation.tenant.name,
      expiresAt: invitation.expiresAt,
      passwordRequired: !user,
    };
  }

  async accept(input: { token: string; name?: string; password?: string }) {
    const invitation = await this.findPending(input.token);
    if (!invitation) throw new BadRequestException(INVALID_INVITE);

    return this.prisma.withTenantContext(invitation.tenantId, async (tx) => {
      const current = await tx.tenantInvitation.findFirst({
        where: {
          id: invitation.id,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      if (!current) throw new BadRequestException(INVALID_INVITE);

      let user = await tx.user.findUnique({ where: { email: current.email } });
      if (user && !user.isActive) {
        throw new ForbiddenException('Conta desativada');
      }
      if (!user) {
        if (!input.password) {
          throw new BadRequestException('Informe uma senha com pelo menos 8 caracteres');
        }
        user = await tx.user.create({
          data: {
            email: current.email,
            name: input.name?.trim() || current.name?.trim() || current.email,
            passwordHash: await this.passwords.hash(input.password),
          },
        });
      }

      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId: current.tenantId, userId: user.id } },
      });
      if (!membership) {
        await tx.tenantMembership.create({
          data: { tenantId: current.tenantId, userId: user.id, role: current.role },
        });
      }

      for (const assignment of projectAssignments(current.projectAssignments)) {
        const project = await tx.project.findUnique({ where: { id: assignment.projectId } });
        if (!project) throw new BadRequestException('Projeto do convite não encontrado');
        await tx.projectMembership.upsert({
          where: {
            tenantId_projectId_userId: {
              tenantId: current.tenantId,
              projectId: assignment.projectId,
              userId: user.id,
            },
          },
          update: { role: assignment.role },
          create: {
            tenantId: current.tenantId,
            projectId: assignment.projectId,
            userId: user.id,
            role: assignment.role,
          },
        });
      }

      await tx.tenantInvitation.update({
        where: { id: current.id },
        data: { acceptedAt: new Date() },
      });
      await this.audit.write(tx, {
        tenantId: current.tenantId,
        actorUserId: user.id,
        action: 'member.accepted',
        resourceType: 'user',
        resourceId: user.id,
        payload: { email: user.email, role: current.role },
      });
      return { ok: true as const, email: user.email };
    });
  }

  private async findPending(token: string): Promise<PendingInvitation | null> {
    if (token.trim().length < 20) return null;
    const tokenHash = sha256(token);
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.invitation_token_hash', ${tokenHash}, true)`;
      return tx.tenantInvitation.findFirst({
        where: {
          tokenHash,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        include: { tenant: true },
      });
    });
  }
}
