import 'reflect-metadata';
import { ProjectRole, TenantRole } from '@prisma/client';
import { PROJECT_ROLE_KEY, RequireProjectRole, RequireTenantRole, TENANT_ROLE_KEY } from './decorators';

describe('permission decorators', () => {
  it('stores the required organization and project roles', () => {
    class Sample {
      @RequireTenantRole('ADMIN' satisfies TenantRole)
      @RequireProjectRole('QA_LEAD' satisfies ProjectRole)
      handler(): void {}
    }
    expect(Reflect.getMetadata(TENANT_ROLE_KEY, Sample.prototype.handler)).toBe('ADMIN');
    expect(Reflect.getMetadata(PROJECT_ROLE_KEY, Sample.prototype.handler)).toBe('QA_LEAD');
  });
});
