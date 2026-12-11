import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { lockWritableProject, requireUuid } from './project-lock';
import type { CreateSuiteInput, UpdateSuiteInput } from './schemas';
import { applySuitePlacement, SuiteCycleError, SUITE_CYCLE_MESSAGE } from './suite-tree';

const PARENT_MESSAGE = 'A suíte pai não pertence a este projeto';

@Injectable()
export class SuitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(tenantId: string, projectId: string) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const suites = await tx.suite.findMany({
        where: { projectId },
        orderBy: [{ position: 'asc' }, { name: 'asc' }],
      });
      const counts = await tx.testCase.groupBy({
        by: ['suiteId'],
        where: { projectId, isArchived: false, suiteId: { not: null } },
        _count: { _all: true },
      });
      const bySuite = new Map(counts.map((row) => [row.suiteId, row._count._all]));
      return suites.map((suite) => ({
        id: suite.id,
        parentId: suite.parentId,
        name: suite.name,
        description: suite.description,
        position: suite.position,
        testCaseCount: bySuite.get(suite.id) ?? 0,
      }));
    });
  }

  create(tenantId: string, userId: string, projectId: string, input: CreateSuiteInput) {
    if (input.parentId) requireUuid(input.parentId, 'Suíte');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      await lockWritableProject(tx, tenantId, projectId);
      if (input.parentId) {
        const parent = await tx.suite.findFirst({ where: { id: input.parentId, projectId } });
        if (!parent) throw new BadRequestException(PARENT_MESSAGE);
      }
      const last = await tx.suite.findFirst({
        where: { projectId, parentId: input.parentId ?? null },
        orderBy: { position: 'desc' },
      });
      const created = await tx.suite.create({
        data: {
          tenantId,
          projectId,
          parentId: input.parentId ?? null,
          name: input.name,
          description: input.description ?? null,
          position: last ? last.position + 1 : 0,
        },
      });
      await this.audit.write(tx, {
        tenantId,
        actorUserId: userId,
        action: 'suite.created',
        resourceType: 'suite',
        resourceId: created.id,
        payload: { projectId, parentId: created.parentId, name: created.name },
      });
      return {
        id: created.id,
        parentId: created.parentId,
        name: created.name,
        description: created.description,
        position: created.position,
        testCaseCount: 0,
      };
    });
  }

  update(
    tenantId: string,
    userId: string,
    projectId: string,
    suiteId: string,
    input: UpdateSuiteInput,
  ) {
    requireUuid(suiteId, 'Suíte');
    if (input.parentId) requireUuid(input.parentId, 'Suíte');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      await lockWritableProject(tx, tenantId, projectId);
      const suites = await tx.suite.findMany({ where: { projectId } });
      const current = suites.find((suite) => suite.id === suiteId);
      if (!current) throw new NotFoundException('Suíte não encontrada');

      const structural = input.parentId !== undefined || input.position !== undefined;
      if (structural) {
        const nextParent = input.parentId === undefined ? current.parentId : input.parentId;
        if (nextParent && !suites.some((suite) => suite.id === nextParent)) {
          throw new BadRequestException(PARENT_MESSAGE);
        }
        let placed;
        try {
          placed = applySuitePlacement(
            suites.map((suite) => ({
              id: suite.id,
              parentId: suite.parentId,
              position: suite.position,
            })),
            suiteId,
            nextParent,
            input.position,
          );
        } catch (error) {
          if (error instanceof SuiteCycleError) throw new BadRequestException(SUITE_CYCLE_MESSAGE);
          throw error;
        }
        for (const suite of placed) {
          const before = suites.find((item) => item.id === suite.id);
          if (!before) continue;
          const fieldsChanged =
            before.parentId !== suite.parentId || before.position !== suite.position;
          const isTarget = suite.id === suiteId;
          if (!fieldsChanged && !isTarget) continue;
          await tx.suite.update({
            where: { id: suite.id },
            data: {
              parentId: suite.parentId,
              position: suite.position,
              name: isTarget && input.name !== undefined ? input.name : undefined,
              description:
                isTarget && input.description !== undefined ? input.description : undefined,
            },
          });
        }
      } else {
        await tx.suite.update({
          where: { id: suiteId },
          data: {
            name: input.name,
            description: input.description === undefined ? undefined : input.description,
          },
        });
      }

      const metadataChanged = input.name !== undefined || input.description !== undefined;
      if (structural) {
        await this.audit.write(tx, {
          tenantId,
          actorUserId: userId,
          action: 'suite.moved',
          resourceType: 'suite',
          resourceId: suiteId,
          payload: {
            projectId,
            parentId: input.parentId === undefined ? current.parentId : input.parentId,
            position: input.position ?? null,
            previousParentId: current.parentId,
          },
        });
      }
      if (metadataChanged) {
        await this.audit.write(tx, {
          tenantId,
          actorUserId: userId,
          action: 'suite.updated',
          resourceType: 'suite',
          resourceId: suiteId,
          payload: { projectId, name: input.name ?? current.name },
        });
      }

      const updated = await tx.suite.findFirst({ where: { id: suiteId, projectId } });
      if (!updated) throw new NotFoundException('Suíte não encontrada');
      const testCaseCount = await tx.testCase.count({
        where: { projectId, suiteId, isArchived: false },
      });
      return {
        id: updated.id,
        parentId: updated.parentId,
        name: updated.name,
        description: updated.description,
        position: updated.position,
        testCaseCount,
      };
    });
  }

  remove(tenantId: string, userId: string, projectId: string, suiteId: string) {
    requireUuid(suiteId, 'Suíte');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      await lockWritableProject(tx, tenantId, projectId);
      const suites = await tx.suite.findMany({
        where: { projectId },
        orderBy: { position: 'asc' },
      });
      const current = suites.find((suite) => suite.id === suiteId);
      if (!current) throw new NotFoundException('Suíte não encontrada');

      await tx.testCase.updateMany({
        where: { projectId, suiteId },
        data: { suiteId: current.parentId },
      });

      const siblings = suites.filter(
        (suite) => suite.parentId === current.parentId && suite.id !== suiteId,
      );
      const children = suites.filter((suite) => suite.parentId === suiteId);
      const next = [...siblings, ...children];
      for (const [index, suite] of next.entries()) {
        await tx.suite.update({
          where: { id: suite.id },
          data: { parentId: current.parentId, position: index },
        });
      }
      await tx.suite.delete({ where: { id: suiteId } });
      await this.audit.write(tx, {
        tenantId,
        actorUserId: userId,
        action: 'suite.deleted',
        resourceType: 'suite',
        resourceId: suiteId,
        payload: { projectId, name: current.name, parentId: current.parentId },
      });
      return { ok: true };
    });
  }
}
