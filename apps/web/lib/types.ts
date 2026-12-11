export type OrgRole = 'OWNER' | 'ADMIN' | 'MEMBER';
export type ProjectRole = 'QA_LEAD' | 'QA' | 'VIEWER';

export type TenantSummary = {
  id: string;
  name: string;
  slug: string;
  role: OrgRole;
  projectCount: number;
};

export type AuthProfile = {
  user: { id: string; email: string; name: string };
  activeTenant: TenantSummary | null;
  tenants: TenantSummary[];
  csrfToken: string;
};

export type ProjectItem = {
  id: string;
  code: string;
  name: string;
  description: string;
  role: OrgRole | ProjectRole;
};

export type MemberProject = {
  projectId: string;
  code: string;
  name: string;
  role: ProjectRole;
};

export type MemberItem = {
  userId: string;
  name: string;
  email: string;
  role: OrgRole;
  projects: MemberProject[];
};
