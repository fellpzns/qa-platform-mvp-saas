import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isUuid } from '../common/crypto';

export const ARCHIVED_PROJECT_MESSAGE = 'Projeto arquivado é somente leitura';

export function requireUuid(value: string, label: string): void {
  if (!isUuid(value)) {
    throw new BadRequestException(`${label} inválido`);
  }
}

/**
 * Locks the project row for the rest of the transaction so suite moves,
 * default environments, and archive checks cannot race.
 */
export async function lockProject(
  tx: Prisma.TransactionClient,
  tenantId: string,
  projectId: string,
): Promise<{ archivedAt: Date | null }> {
  requireUuid(projectId, 'Projeto');
  const rows = await tx.$queryRaw<Array<{ archived_at: Date | null }>>`
    SELECT archived_at
    FROM projects
    WHERE tenant_id = ${tenantId}::uuid AND id = ${projectId}::uuid
    FOR UPDATE
  `;
  const row = rows[0];
  if (!row) throw new NotFoundException('Projeto não encontrado');
  return { archivedAt: row.archived_at };
}

export async function lockWritableProject(
  tx: Prisma.TransactionClient,
  tenantId: string,
  projectId: string,
): Promise<void> {
  const project = await lockProject(tx, tenantId, projectId);
  if (project.archivedAt) throw new ConflictException(ARCHIVED_PROJECT_MESSAGE);
}
