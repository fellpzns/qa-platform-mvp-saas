import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { lockWritableProject, requireUuid } from './project-lock';
import type { CreateEnvironmentInput, UpdateEnvironmentInput } from './schemas';

function uniqueMessage(error: unknown): string | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
    return null;
  }
  const target = JSON.stringify(error.meta?.target ?? '');
  if (target.includes('default') || target.includes('is_default')) {
    return 'Já existe um ambiente padrão neste projeto';
  }
  return 'Já existe um ambiente com este identificador';
}

function present(environment: {
  id: string;
  name: string;
  slug: string;
  baseUrl: string | null;
  isDefault: boolean;
}) {
  return {
    id: environment.id,
    name: environment.name,
    slug: environment.slug,
    baseUrl: environment.baseUrl,
    isDefault: environment.isDefault,
  };
}

@Injectable()
export class EnvironmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(tenantId: string, projectId: string) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const environments = await tx.environment.findMany({
        where: { projectId },
        orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      });
      return environments.map(present);
    });
  }

  async create(tenantId: string, userId: string, projectId: string, input: CreateEnvironmentInput) {
    try {
      return await this.prisma.withTenantContext(tenantId, async (tx) => {
        await lockWritableProject(tx, tenantId, projectId);
        if (input.isDefault) {
          await tx.environment.updateMany({
            where: { projectId, isDefault: true },
            data: { isDefault: false },
          });
        }
        const created = await tx.environment.create({
          data: {
            tenantId,
            projectId,
            name: input.name,
            slug: input.slug,
            baseUrl: input.baseUrl ?? null,
            isDefault: input.isDefault ?? false,
          },
        });
        await this.audit.write(tx, {
          tenantId,
          actorUserId: userId,
          action: 'environment.created',
          resourceType: 'environment',
          resourceId: created.id,
          payload: { projectId, slug: created.slug, name: created.name },
        });
        return present(created);
      });
    } catch (error) {
      const message = uniqueMessage(error);
      if (message) throw new ConflictException(message);
      throw error;
    }
  }

  async update(
    tenantId: string,
    userId: string,
    projectId: string,
    environmentId: string,
    input: UpdateEnvironmentInput,
  ) {
    requireUuid(environmentId, 'Ambiente');
    try {
      return await this.prisma.withTenantContext(tenantId, async (tx) => {
        await lockWritableProject(tx, tenantId, projectId);
        const current = await tx.environment.findFirst({
          where: { id: environmentId, projectId },
        });
        if (!current) throw new NotFoundException('Ambiente não encontrado');
        if (input.isDefault) {
          await tx.environment.updateMany({
            where: { projectId, isDefault: true, NOT: { id: environmentId } },
            data: { isDefault: false },
          });
        }
        const updated = await tx.environment.update({
          where: { id: environmentId },
          data: {
            name: input.name,
            baseUrl: input.baseUrl === undefined ? undefined : input.baseUrl,
            isDefault: input.isDefault,
          },
        });
        await this.audit.write(tx, {
          tenantId,
          actorUserId: userId,
          action: 'environment.updated',
          resourceType: 'environment',
          resourceId: updated.id,
          payload: { projectId, slug: updated.slug },
        });
        return present(updated);
      });
    } catch (error) {
      const message = uniqueMessage(error);
      if (message) throw new ConflictException(message);
      throw error;
    }
  }

  async remove(tenantId: string, userId: string, projectId: string, environmentId: string) {
    requireUuid(environmentId, 'Ambiente');
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      await lockWritableProject(tx, tenantId, projectId);
      const current = await tx.environment.findFirst({ where: { id: environmentId, projectId } });
      if (!current) throw new NotFoundException('Ambiente não encontrado');
      await tx.testRun.updateMany({
        where: { projectId, environmentId },
        data: { environmentId: null },
      });
      await tx.environment.delete({ where: { id: environmentId } });
      await this.audit.write(tx, {
        tenantId,
        actorUserId: userId,
        action: 'environment.deleted',
        resourceType: 'environment',
        resourceId: environmentId,
        payload: { projectId, slug: current.slug },
      });
      return { ok: true };
    });
  }
}
