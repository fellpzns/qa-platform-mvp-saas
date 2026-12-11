import { roleLabel } from '@/lib/labels';

const tone: Record<string, string> = {
  OWNER: 'bg-brand text-white',
  ADMIN: 'bg-subtle text-ink border border-line',
  MEMBER: 'bg-subtle text-muted',
  QA_LEAD: 'bg-brand text-white',
  QA: 'bg-subtle text-ink border border-line',
  VIEWER: 'bg-subtle text-muted',
};

export function RoleBadge({ role }: { role: string }) {
  return (
    <span
      className={`inline-flex h-6 items-center rounded px-2 text-xs font-medium ${tone[role] ?? 'bg-subtle text-muted'}`}
    >
      {roleLabel(role)}
    </span>
  );
}
