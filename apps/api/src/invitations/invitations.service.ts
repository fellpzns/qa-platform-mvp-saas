import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, ProjectRole } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { sha256 } from '../common/crypto';
import { PasswordService } from '../auth/password.service';
import { PrismaService } from '../prisma/prisma.service';

const INVALID_INVITE = 'Convite inválido ou expirado';
const CONFIRM_ACCOUNT = 'Confirme a senha da conta para aceitar o convite';
const PROJECT_ROLES = new Set<ProjectRole>(['QA_LEAD', 'QA', 'VIEWER']);

type PendingInvitation = Prisma.TenantInvitationGetPayload<{ include: { tenant: true } }>;

export type AcceptInvitationCommand = {
  token: string;
  name?: string;
  password?: string;
  currentPassword?: string;
  actorEmail?: string | null;
};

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
    return {
      email: invitation.email,
      name: invitation.name,
      role: invitation.role,
      tenantName: invitation.tenant.name,
      expiresAt: invitation.expiresAt,
    };
  }

  async accept(input: AcceptInvitationCommand) {
    const invitation = await this.findPending(input.token);
    if (!invitation) throw new BadRequestException(INVALID_INVITE);
    const proof = input.currentPassword ?? input.password;

    return this.prisma.withTenantContext(invitation.tenantId, async (tx) => {
      const existing = await tx.user.findUnique({ where: { email: invitation.email } });
      if (existing && !existing.isActive) {
        throw new ForbiddenException('Conta desativada');
      }
      if (existing) {
        await this.assertExistingAccountConsent(existing, input.actorEmail, proof);
      } else if (!proof) {
        throw new BadRequestException('Informe uma senha com pelo menos 8 caracteres');
      }

      const consumed = await tx.tenantInvitation.updateMany({
        where: {
          id: invitation.id,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { acceptedAt: new Date() },
      });
      if (consumed.count !== 1) throw new BadRequestException(INVALID_INVITE);

      let user = existing;
      if (!user) {
        user = await tx.user.create({
          data: {
            email: invitation.email,
            name: input.name?.trim() || invitation.name?.trim() || invitation.email,
            passwordHash: await this.passwords.hash(proof!),
          },
        });
      }

      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId: invitation.tenantId, userId: user.id } },
      });
      if (!membership) {
        await tx.tenantMembership.create({
          data: { tenantId: invitation.tenantId, userId: user.id, role: invitation.role },
        });
      }

      for (const assignment of projectAssignments(invitation.projectAssignments)) {
        const project = await tx.project.findUnique({ where: { id: assignment.projectId } });
        if (!project) throw new BadRequestException('Projeto do convite não encontrado');
        await tx.projectMembership.upsert({
          where: {
            tenantId_projectId_userId: {
              tenantId: invitation.tenantId,
              projectId: assignment.projectId,
              userId: user.id,
            },
          },
          update: { role: assignment.role },
          create: {
            tenantId: invitation.tenantId,
            projectId: assignment.projectId,
            userId: user.id,
            role: assignment.role,
          },
        });
      }

      await this.audit.write(tx, {
        tenantId: invitation.tenantId,
        actorUserId: user.id,
        action: 'member.accepted',
        resourceType: 'user',
        resourceId: user.id,
        payload: { email: user.email, role: invitation.role },
      });
      return { ok: true as const, email: user.email };
    });
  }

  private async assertExistingAccountConsent(
    user: { email: string; passwordHash: string },
    actorEmail: string | null | undefined,
    proof: string | undefined,
  ): Promise<void> {
    const sessionMatches = Boolean(
      actorEmail && actorEmail.toLowerCase() === user.email.toLowerCase(),
    );
    if (sessionMatches) return;
    const valid = proof ? await this.passwords.verify(user.passwordHash, proof) : false;
    if (!valid) throw new UnauthorizedException(CONFIRM_ACCOUNT);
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
