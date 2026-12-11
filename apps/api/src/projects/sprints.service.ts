import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { SprintStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { lockWritableProject, requireUuid } from './project-lock';
import type { CreateSprintInput, UpdateSprintInput } from './schemas';

function parseDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function formatDate(value: Date): string {
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, '0');
  const day = String(value.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function present(sprint: {
  id: string;
  name: string;
  goal: string | null;
  startDate: Date;
  endDate: Date;
  status: SprintStatus;
  externalId: string | null;
}) {
  return {
    id: sprint.id,
    name: sprint.name,
    goal: sprint.goal,
    startDate: formatDate(sprint.startDate),
    endDate: formatDate(sprint.endDate),
    status: sprint.status,
    externalId: sprint.externalId,
  };
}

function assertRange(start: string, end: string): void {
  if (end < start) {
    throw new BadRequestException('A data final deve ser igual ou posterior à inicial');
  }
}

@Injectable()
export class SprintsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(tenantId: string, projectId: string) {
    const sprints = await this.prisma.withTenantContext(tenantId, (tx) =>
      tx.sprint.findMany({ where: { projectId } }),
    );
    return sprints.map(present).sort((a, b) => {
      if (a.status === 'ACTIVE' && b.status !== 'ACTIVE') return -1;
      if (b.status === 'ACTIVE' && a.status !== 'ACTIVE') return 1;
      return b.startDate.localeCompare(a.startDate);
    });
  }

  create(tenantId: string, userId: string, projectId: string, input: CreateSprintInput) {
    assertRange(input.startDate, input.endDate);
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      await lockWritableProject(tx, tenantId, projectId);
      const created = await tx.sprint.create({
        data: {
          tenantId,
          projectId,
          name: input.name,
          goal: input.goal ?? null,
          startDate: parseDate(input.startDate),
          endDate: parseDate(input.endDate),
          status: input.status ?? 'PLANNED',
          externalId: input.externalId ?? null,
        },
      });
      await this.audit.write(tx, {
        tenantId,
        actorUserId: userId,
        action: 'sprint.created',
        resourceType: 'sprint',
        resourceId: created.id,
        payload: { projectId, name: created.name, externalId: created.externalId },
      });
      return present(created);
    });
  }

  update(
    tenantId: string,
    userId: string,
    projectId: string,
    sprintId: string,
    input: UpdateSprintInput,
  ) {
    requireUuid(sprintId, 'Sprint');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      await lockWritableProject(tx, tenantId, projectId);
      const current = await tx.sprint.findFirst({ where: { id: sprintId, projectId } });
      if (!current) throw new NotFoundException('Sprint não encontrada');
      const start = input.startDate ?? formatDate(current.startDate);
      const end = input.endDate ?? formatDate(current.endDate);
      assertRange(start, end);
      const updated = await tx.sprint.update({
        where: { id: sprintId },
        data: {
          name: input.name,
          goal: input.goal === undefined ? undefined : input.goal,
          startDate: input.startDate ? parseDate(input.startDate) : undefined,
          endDate: input.endDate ? parseDate(input.endDate) : undefined,
          status: input.status,
          externalId: input.externalId === undefined ? undefined : input.externalId,
        },
      });
      await this.audit.write(tx, {
        tenantId,
        actorUserId: userId,
        action: 'sprint.updated',
        resourceType: 'sprint',
        resourceId: updated.id,
        payload: { projectId, name: updated.name },
      });
      return present(updated);
    });
  }

  remove(tenantId: string, userId: string, projectId: string, sprintId: string) {
    requireUuid(sprintId, 'Sprint');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      await lockWritableProject(tx, tenantId, projectId);
      const current = await tx.sprint.findFirst({ where: { id: sprintId, projectId } });
      if (!current) throw new NotFoundException('Sprint não encontrada');
      await tx.testRun.updateMany({
        where: { projectId, sprintId },
        data: { sprintId: null },
      });
      await tx.sprint.delete({ where: { id: sprintId } });
      await this.audit.write(tx, {
        tenantId,
        actorUserId: userId,
        action: 'sprint.deleted',
        resourceType: 'sprint',
        resourceId: sprintId,
        payload: { projectId, name: current.name },
      });
      return { ok: true };
    });
  }
}
