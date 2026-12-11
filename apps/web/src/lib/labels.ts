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
