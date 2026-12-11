import type { TenantRole } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; email: string; name: string };
      sessionId?: string;
      activeTenantId?: string | null;
      csrfToken?: string;
      tenantRole?: TenantRole;
    }
  }
}

export {};
