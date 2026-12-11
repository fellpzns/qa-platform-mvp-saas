import 'reflect-metadata';
import { ProjectRole, TenantRole } from '@prisma/client';
import {
  IS_PUBLIC_KEY,
  PROJECT_ROLE_KEY,
  Public,
  RequireProjectRole,
  RequireTenantRole,
  TENANT_ROLE_KEY,
} from './decorators';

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

  it('marks a route as public', () => {
    class Sample {
      @Public()
      handler(): void {}
    }
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, Sample.prototype.handler)).toBe(true);
  });
});
