import { ProjectRole, TenantRole } from '@prisma/client';

const TENANT_RANK: Record<TenantRole, number> = {
  MEMBER: 1,
  ADMIN: 2,
  OWNER: 3,
};

const PROJECT_RANK: Record<ProjectRole, number> = {
  VIEWER: 1,
  QA: 2,
  QA_LEAD: 3,
};

export function tenantRoleAllows(actual: TenantRole, required: TenantRole): boolean {
  return TENANT_RANK[actual] >= TENANT_RANK[required];
}

export function projectRoleAllows(actual: ProjectRole, required: ProjectRole): boolean {
  return PROJECT_RANK[actual] >= PROJECT_RANK[required];
}

export function isOrgWideRole(role: TenantRole): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}

export type AccessDecision = 'allow' | 'not_found' | 'forbidden';

/**
 * Zero-trust project access.
 * Missing project, missing tenant membership, or a member with no project
 * link all collapse to not_found so existence is not leaked. A member who
 * has a link but not a high enough role is forbidden.
 */
export function decideProjectAccess(input: {
  projectExists: boolean;
  tenantRole: TenantRole | null;
  projectRole: ProjectRole | null;
  required: ProjectRole;
}): AccessDecision {
  if (!input.projectExists || !input.tenantRole) return 'not_found';
  if (isOrgWideRole(input.tenantRole)) return 'allow';
  if (!input.projectRole) return 'not_found';
  if (!projectRoleAllows(input.projectRole, input.required)) return 'forbidden';
  return 'allow';
}
