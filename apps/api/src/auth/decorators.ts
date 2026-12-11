import { SetMetadata } from '@nestjs/common';
import { ProjectRole, TenantRole } from '@prisma/client';

export const TENANT_ROLE_KEY = 'requiredTenantRole';
export const PROJECT_ROLE_KEY = 'requiredProjectRole';
export const IS_PUBLIC_KEY = 'isPublic';

/** Opts a route out of the global session guard. Health, login, and invitation accept. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Minimum organization role. OWNER satisfies ADMIN, and both satisfy MEMBER. */
export const RequireTenantRole = (role: TenantRole) => SetMetadata(TENANT_ROLE_KEY, role);

/** Minimum project role. Organization OWNER and ADMIN bypass this check. */
export const RequireProjectRole = (role: ProjectRole) => SetMetadata(PROJECT_ROLE_KEY, role);
