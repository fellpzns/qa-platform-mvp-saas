import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateEnvironmentInput, UpdateEnvironmentInput } from './schemas';

function isUnique(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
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
  constructor(private readonly prisma: PrismaService) {}

  list(tenantId: string, projectId: string) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const environments = await tx.environment.findMany({
        where: { projectId },
        orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      });
      return environments.map(present);
    });
  }

  async create(tenantId: string, projectId: string, input: CreateEnvironmentInput) {
    try {
      return await this.prisma.withTenantContext(tenantId, async (tx) => {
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
        return present(created);
      });
    } catch (error) {
      if (isUnique(error)) {
        throw new ConflictException('Já existe um ambiente com este identificador');
      }
      throw error;
    }
  }

  async update(
    tenantId: string,
    projectId: string,
    environmentId: string,
    input: UpdateEnvironmentInput,
  ) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const current = await tx.environment.findFirst({ where: { id: environmentId, projectId } });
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
      return present(updated);
    });
  }

  async remove(tenantId: string, projectId: string, environmentId: string) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const current = await tx.environment.findFirst({ where: { id: environmentId, projectId } });
      if (!current) throw new NotFoundException('Ambiente não encontrado');
      await tx.environment.delete({ where: { id: environmentId } });
      return { ok: true };
    });
  }
}
