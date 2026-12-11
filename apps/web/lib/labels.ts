export const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MEMBER: 'Member',
  QA_LEAD: 'QA Lead',
  QA: 'QA',
  VIEWER: 'Viewer',
};

export function roleLabel(role: string): string {
  return ROLE_LABEL[role] ?? role;
}

export const SPRINT_STATUS_LABEL: Record<string, string> = {
  PLANNED: 'Planejada',
  ACTIVE: 'Ativa',
  CLOSED: 'Encerrada',
};

export function canEditProject(role: string | undefined): boolean {
  return role === 'OWNER' || role === 'ADMIN' || role === 'QA_LEAD';
}

export function canEditSuites(role: string | undefined): boolean {
  return role === 'OWNER' || role === 'ADMIN' || role === 'QA_LEAD' || role === 'QA';
}

export function canArchiveProject(role: string | undefined): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}
