'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { markPendingOrg } from '@/lib/navigation';
import type { AuthProfile, ProjectItem } from '@/lib/types';
import { RoleBadge } from './RoleBadge';
import { ThemeToggle } from './ThemeToggle';

function projectFromPath(pathname: string): { org: string; code: string } | null {
  const match = pathname.match(/^\/([^/]+)\/p\/([^/]+)(?:\/|$)/);
  if (!match?.[1] || !match[2]) return null;
  return { org: decodeURIComponent(match[1]), code: decodeURIComponent(match[2]) };
}

export function AppShell({
  children,
  profile,
  onProfile,
}: {
  children: React.ReactNode;
  profile: AuthProfile;
  onProfile: (profile: AuthProfile | null) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [switching, setSwitching] = useState(false);
  const [project, setProject] = useState<ProjectItem | null>(null);
  const active = profile.activeTenant;
  const canManage = active?.role === 'OWNER' || active?.role === 'ADMIN';
  const current = projectFromPath(pathname);
  const inProject = Boolean(current && active && current.org === active.slug);

  useEffect(() => {
    if (!inProject || !current) {
      setProject(null);
      return;
    }
    let cancelled = false;
    void api<ProjectItem>(`/projects/code/${encodeURIComponent(current.code)}`)
      .then((next) => {
        if (!cancelled) setProject(next);
      })
      .catch(() => {
        if (!cancelled) setProject(null);
      });
    return () => {
      cancelled = true;
    };
  }, [inProject, current?.org, current?.code, active?.id]);

  async function switchOrg(tenantId: string) {
    const target = profile.tenants.find((tenant) => tenant.id === tenantId);
    if (!target || target.id === active?.id) return;
    setSwitching(true);
    markPendingOrg(target.slug);
    try {
      const next = await api<AuthProfile>('/auth/switch-tenant', {
        method: 'POST',
        body: JSON.stringify({ tenantId }),
      });
      onProfile(next);
      router.push(`/${target.slug}/projects`);
      router.refresh();
    } finally {
      setSwitching(false);
    }
  }

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
    } finally {
      markPendingOrg(null);
      onProfile(null);
      window.location.assign('/login');
    }
  }

  const casesHref = current ? `/${current.org}/p/${current.code}/cases` : '#';
  const settingsHref = current ? `/${current.org}/p/${current.code}/settings` : '#';

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="fixed inset-x-0 top-0 z-30 flex h-12 items-center gap-4 border-b border-line bg-panel px-4">
        <span className="text-sm font-semibold tracking-tight">QA Platform</span>
        <label className="sr-only" htmlFor="org-switcher">
          Organização ativa
        </label>
        <select
          id="org-switcher"
          data-testid="org-switcher"
          className="h-8 max-w-56 rounded border border-line bg-canvas px-2 text-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          value={active?.id ?? ''}
          disabled={switching || !active}
          onChange={(event) => void switchOrg(event.target.value)}
        >
          {profile.tenants.map((tenant) => (
            <option key={tenant.id} value={tenant.id}>
              {tenant.name}
            </option>
          ))}
        </select>
        {active ? <RoleBadge role={active.role} /> : null}
        <nav className="ml-2 flex items-center gap-1">
          {active ? (
            <Link
              data-testid="nav-projects"
              href={`/${active.slug}/projects`}
              className="rounded px-2.5 py-1 text-sm text-muted hover:bg-subtle hover:text-ink"
            >
              Projetos
            </Link>
          ) : null}
          {active && canManage ? (
            <Link
              data-testid="nav-members"
              href={`/${active.slug}/members`}
              className="rounded px-2.5 py-1 text-sm text-muted hover:bg-subtle hover:text-ink"
            >
              Membros
            </Link>
          ) : null}
        </nav>
        {inProject && current ? (
          <div
            className="hidden min-w-0 items-center gap-2 border-l border-line pl-3 sm:flex"
            data-testid="project-context"
          >
            <span className="font-mono text-xs tracking-wide">{project?.code ?? current.code}</span>
            <span className="truncate text-sm">{project?.name ?? 'Projeto'}</span>
          </div>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden text-xs text-muted sm:inline">{profile.user.email}</span>
          <ThemeToggle />
          <button
            type="button"
            data-testid="logout"
            onClick={() => void logout()}
            className="h-8 rounded border border-line px-2.5 text-xs text-muted hover:text-ink"
          >
            Sair
          </button>
        </div>
      </header>
      {inProject && current ? (
        <nav className="fixed inset-x-0 top-12 z-20 flex h-10 items-end gap-1 border-b border-line bg-panel px-4">
          <Link
            data-testid="nav-cases"
            href={casesHref}
            className={`border-b-2 px-3 py-2 text-sm ${pathname.startsWith(casesHref) ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}
          >
            Casos & Suítes
          </Link>
          <Link
            data-testid="nav-settings"
            href={settingsHref}
            className={`border-b-2 px-3 py-2 text-sm ${pathname.startsWith(settingsHref) ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}
          >
            Configurações
          </Link>
        </nav>
      ) : null}
      <main className={inProject ? 'flex h-screen flex-col pt-[5.5rem]' : 'px-6 pb-16 pt-16'}>
        {switching ? <p className="px-6 text-sm text-muted">Trocando de organização…</p> : children}
      </main>
    </div>
  );
}
