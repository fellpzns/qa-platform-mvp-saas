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
  description: string | null;
  role: OrgRole | ProjectRole;
  testCaseCount: number;
  activeRunCount: number;
  archivedAt: string | null;
};

export type EnvironmentItem = {
  id: string;
  name: string;
  slug: string;
  baseUrl: string | null;
  isDefault: boolean;
};

export type SprintStatus = 'PLANNED' | 'ACTIVE' | 'CLOSED';

export type SprintItem = {
  id: string;
  name: string;
  goal: string | null;
  startDate: string;
  endDate: string;
  status: SprintStatus;
  externalId: string | null;
};

export type SuiteItem = {
  id: string;
  parentId: string | null;
  name: string;
  description: string | null;
  position: number;
  testCaseCount: number;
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
