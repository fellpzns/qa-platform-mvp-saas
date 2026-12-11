import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TenantRole } from '@prisma/client';
import { createProjectSchema, type CreateProjectInput } from '@qa/shared';
import { AuditService } from '../audit/audit.service';
import { isOrgWideRole } from '../common/roles';
import { lockProject, lockWritableProject } from './project-lock';
import { PrismaService } from '../prisma/prisma.service';

const ACTIVE_RUNS = ['OPEN', 'IN_PROGRESS'] as const;

const projectCount = {
  testCases: { where: { isArchived: false } },
  testRuns: { where: { status: { in: [...ACTIVE_RUNS] } } },
} satisfies Prisma.ProjectCountOutputTypeSelect;

function asNotFound(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
    throw new NotFoundException('Projeto não encontrado');
  }
  throw error;
}

function isUnique(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

type ProjectWithCount = Prisma.ProjectGetPayload<{
  include: { _count: { select: typeof projectCount } };
}>;

function presentProject(project: ProjectWithCount, role: string) {
  const { _count, ...rest } = project;
  return {
    ...rest,
    role,
    testCaseCount: _count.testCases,
    activeRunCount: _count.testRuns,
  };
}

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(tenantId: string, userId: string, includeArchived: boolean) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (!membership) return [];
      const archived = includeArchived ? {} : { archivedAt: null };

      if (isOrgWideRole(membership.role)) {
        const projects = await tx.project.findMany({
          where: archived,
          orderBy: { code: 'asc' },
          include: { _count: { select: projectCount } },
        });
        return projects.map((project) => presentProject(project, membership.role));
      }

      const links = await tx.projectMembership.findMany({
        where: { userId, project: archived },
        include: { project: { include: { _count: { select: projectCount } } } },
        orderBy: { project: { code: 'asc' } },
      });
      return links.map((link) => presentProject(link.project, link.role));
    });
  }

  async get(tenantId: string, userId: string, projectId: string) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const project = await tx.project.findUnique({
        where: { id: projectId },
        include: { _count: { select: projectCount } },
      });
      if (!project) throw new NotFoundException('Projeto não encontrado');
      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (!membership) throw new NotFoundException('Projeto não encontrado');
      if (isOrgWideRole(membership.role)) return presentProject(project, membership.role);
      const link = await tx.projectMembership.findUnique({
        where: { tenantId_projectId_userId: { tenantId, projectId, userId } },
      });
      if (!link) throw new NotFoundException('Projeto não encontrado');
      return presentProject(project, link.role);
    });
  }

  async getByCode(tenantId: string, userId: string, code: string) {
    const normalized = code.trim().toUpperCase();
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const project = await tx.project.findUnique({
        where: { tenantId_code: { tenantId, code: normalized } },
        include: { _count: { select: projectCount } },
      });
      if (!project) throw new NotFoundException('Projeto não encontrado');
      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (!membership) throw new NotFoundException('Projeto não encontrado');
      if (isOrgWideRole(membership.role)) return presentProject(project, membership.role);
      const link = await tx.projectMembership.findUnique({
        where: { tenantId_projectId_userId: { tenantId, projectId: project.id, userId } },
      });
      if (!link) throw new NotFoundException('Projeto não encontrado');
      return presentProject(project, link.role);
    });
  }

  async create(tenantId: string, userId: string, input: CreateProjectInput) {
    const parsed = createProjectSchema.parse(input);
    try {
      return await this.prisma.withTenantContext(tenantId, async (tx) => {
        const project = await tx.project.create({
          data: {
            tenantId,
            code: parsed.code,
            name: parsed.name,
            description: parsed.description ? parsed.description : null,
          },
        });
        await this.audit.write(tx, {
          tenantId,
          actorUserId: userId,
          action: 'project.created',
          resourceType: 'project',
          resourceId: project.id,
          payload: { code: project.code, name: project.name },
        });
        return project;
      });
    } catch (error) {
      if (isUnique(error)) {
        throw new ConflictException('Já existe um projeto com este código');
      }
      throw error;
    }
  }

  async update(
    tenantId: string,
    userId: string,
    projectId: string,
    data: { name?: string; description?: string | null },
  ) {
    try {
      return await this.prisma.withTenantContext(tenantId, async (tx) => {
        await lockWritableProject(tx, tenantId, projectId);
        const updated = await tx.project.update({ where: { id: projectId }, data });
        await this.audit.write(tx, {
          tenantId,
          actorUserId: userId,
          action: 'project.updated',
          resourceType: 'project',
          resourceId: updated.id,
          payload: { code: updated.code, name: updated.name },
        });
        return updated;
      });
    } catch (error) {
      asNotFound(error);
    }
  }

  async archive(tenantId: string, userId: string, projectId: string, tenantRole: TenantRole) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      await lockProject(tx, tenantId, projectId);
      if (!isOrgWideRole(tenantRole)) {
        throw new ForbiddenException('Permissão insuficiente');
      }
      const project = await tx.project.findUnique({ where: { id: projectId } });
      if (!project) throw new NotFoundException('Projeto não encontrado');
      if (project.archivedAt) return project;
      const archived = await tx.project.update({
        where: { id: projectId },
        data: { archivedAt: new Date() },
      });
      await this.audit.write(tx, {
        tenantId,
        actorUserId: userId,
        action: 'project.archived',
        resourceType: 'project',
        resourceId: project.id,
        payload: { code: project.code },
      });
      return archived;
    });
  }

  async unarchive(tenantId: string, userId: string, projectId: string, tenantRole: TenantRole) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      await lockProject(tx, tenantId, projectId);
      if (!isOrgWideRole(tenantRole)) {
        throw new ForbiddenException('Permissão insuficiente');
      }
      const locked = await tx.project.findUnique({ where: { id: projectId } });
      if (!locked) throw new NotFoundException('Projeto não encontrado');
      if (!locked.archivedAt) return locked;
      const restored = await tx.project.update({
        where: { id: projectId },
        data: { archivedAt: null },
      });
      await this.audit.write(tx, {
        tenantId,
        actorUserId: userId,
        action: 'project.unarchived',
        resourceType: 'project',
        resourceId: restored.id,
        payload: { code: restored.code },
      });
      return restored;
    });
  }
}
