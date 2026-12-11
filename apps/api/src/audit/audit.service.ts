import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

@Injectable()
export class AuditService {
  async write(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      actorUserId: string;
      action: string;
      resourceType: string;
      resourceId?: string | null;
      payload?: Prisma.InputJsonValue;
    },
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorUserId: input.actorUserId,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        payload: input.payload ?? {},
      },
    });
  }
}
