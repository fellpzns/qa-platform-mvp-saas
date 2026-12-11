import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantRole } from '@prisma/client';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { tenantRoleAllows } from '../../common/roles';
import { TENANT_ROLE_KEY } from '../decorators';

@Injectable()
export class TenantMembershipGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user;
    const tenantId = request.activeTenantId;
    if (!user || !tenantId) {
      throw new ForbiddenException('Nenhuma organização ativa');
    }

    const membership = await this.prisma.withTenantContext(tenantId, (tx) =>
      tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId: user.id } },
      }),
    );
    if (!membership) {
      throw new ForbiddenException('Você não pertence a esta organização');
    }

    const required = this.reflector.getAllAndOverride<TenantRole | undefined>(TENANT_ROLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (required && !tenantRoleAllows(membership.role, required)) {
      throw new ForbiddenException('Permissão insuficiente');
    }

    request.tenantRole = membership.role;
    return true;
  }
}
