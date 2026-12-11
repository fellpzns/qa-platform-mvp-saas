import { decideProjectAccess, projectRoleAllows, tenantRoleAllows } from './roles';

describe('role helpers', () => {
  it('ranks organization roles OWNER > ADMIN > MEMBER', () => {
    expect(tenantRoleAllows('OWNER', 'ADMIN')).toBe(true);
    expect(tenantRoleAllows('ADMIN', 'ADMIN')).toBe(true);
    expect(tenantRoleAllows('MEMBER', 'ADMIN')).toBe(false);
    expect(tenantRoleAllows('ADMIN', 'MEMBER')).toBe(true);
  });

  it('ranks project roles QA_LEAD > QA > VIEWER', () => {
    expect(projectRoleAllows('QA_LEAD', 'QA')).toBe(true);
    expect(projectRoleAllows('QA', 'QA_LEAD')).toBe(false);
    expect(projectRoleAllows('VIEWER', 'VIEWER')).toBe(true);
  });

  it('hides projects from members without a link and forbids a weak role', () => {
    expect(
      decideProjectAccess({
        projectExists: false,
        tenantRole: 'MEMBER',
        projectRole: null,
        required: 'VIEWER',
      }),
    ).toBe('not_found');
    expect(
      decideProjectAccess({
        projectExists: true,
        tenantRole: 'MEMBER',
        projectRole: null,
        required: 'VIEWER',
      }),
    ).toBe('not_found');
    expect(
      decideProjectAccess({
        projectExists: true,
        tenantRole: 'MEMBER',
        projectRole: 'VIEWER',
        required: 'QA_LEAD',
      }),
    ).toBe('forbidden');
    expect(
      decideProjectAccess({
        projectExists: true,
        tenantRole: 'MEMBER',
        projectRole: 'QA_LEAD',
        required: 'QA_LEAD',
      }),
    ).toBe('allow');
    expect(
      decideProjectAccess({
        projectExists: true,
        tenantRole: 'OWNER',
        projectRole: null,
        required: 'QA_LEAD',
      }),
    ).toBe('allow');
    expect(
      decideProjectAccess({
        projectExists: true,
        tenantRole: 'ADMIN',
        projectRole: null,
        required: 'VIEWER',
      }),
    ).toBe('allow');
    expect(
      decideProjectAccess({
        projectExists: true,
        tenantRole: null,
        projectRole: 'QA_LEAD',
        required: 'VIEWER',
      }),
    ).toBe('not_found');
  });
});
