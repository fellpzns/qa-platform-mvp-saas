import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ProjectRole } from '@prisma/client';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { decideProjectAccess } from '../../common/roles';
import { isUuid } from '../../common/crypto';
import { PROJECT_ROLE_KEY } from '../decorators';

@Injectable()
export class ProjectMembershipGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<ProjectRole | undefined>(PROJECT_ROLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<Request>();
    const rawId = request.params?.projectId;
    const projectId = Array.isArray(rawId) ? rawId[0] : rawId;
    const hasProjectParam = typeof projectId === 'string' && projectId.length > 0;
    if (!required && !hasProjectParam) return true;
    if (!required || !hasProjectParam) {
      throw new ForbiddenException('Rota de projeto sem papel exigido');
    }

    const user = request.user;
    const tenantId = request.activeTenantId;
    if (!user || !tenantId) {
      throw new ForbiddenException('Nenhuma organização ativa');
    }
    if (!isUuid(projectId)) {
      throw new NotFoundException('Projeto não encontrado');
    }

    const decision = await this.prisma.withTenantContext(tenantId, async (tx) => {
      const project = await tx.project.findUnique({ where: { id: projectId } });
      const membership = await tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId: user.id } },
      });
      const link = project
        ? await tx.projectMembership.findUnique({
            where: { tenantId_projectId_userId: { tenantId, projectId, userId: user.id } },
          })
        : null;
      return decideProjectAccess({
        projectExists: Boolean(project),
        tenantRole: membership?.role ?? null,
        projectRole: link?.role ?? null,
        required,
      });
    });

    if (decision === 'not_found') throw new NotFoundException('Projeto não encontrado');
    if (decision === 'forbidden') {
      throw new ForbiddenException('Permissão insuficiente para este projeto');
    }
    return true;
  }
}
