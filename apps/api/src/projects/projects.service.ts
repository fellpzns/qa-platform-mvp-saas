import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isOrgWideRole } from '../common/roles';

function asNotFound(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
    throw new NotFoundException('Projeto não encontrado');
  }
  throw error;
}

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string, userId: string) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (!membership) return [];

      if (isOrgWideRole(membership.role)) {
        const projects = await tx.project.findMany({ orderBy: { code: 'asc' } });
        return projects.map((project) => ({ ...project, role: membership.role }));
      }

      const links = await tx.projectMembership.findMany({
        where: { userId },
        include: { project: true },
        orderBy: { project: { code: 'asc' } },
      });
      return links.map((link) => ({ ...link.project, role: link.role }));
    });
  }

  async get(tenantId: string, userId: string, projectId: string) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const project = await tx.project.findUnique({ where: { id: projectId } });
      if (!project) throw new NotFoundException('Projeto não encontrado');
      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (!membership) throw new NotFoundException('Projeto não encontrado');
      if (isOrgWideRole(membership.role)) return { ...project, role: membership.role };
      const link = await tx.projectMembership.findUnique({
        where: { tenantId_projectId_userId: { tenantId, projectId, userId } },
      });
      return { ...project, role: link?.role ?? 'VIEWER' };
    });
  }

  async update(
    tenantId: string,
    projectId: string,
    data: { name?: string; description?: string },
  ) {
    try {
      return await this.prisma.withTenantContext(tenantId, (tx) =>
        tx.project.update({ where: { id: projectId }, data }),
      );
    } catch (error) {
      asNotFound(error);
    }
  }
}
