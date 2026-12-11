'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { markPendingOrg } from '@/lib/navigation';
import type { AuthProfile } from '@/lib/types';
import { RoleBadge } from './RoleBadge';
import { ThemeToggle } from './ThemeToggle';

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
  const [switching, setSwitching] = useState(false);
  const active = profile.activeTenant;
  const canManage = active?.role === 'OWNER' || active?.role === 'ADMIN';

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
          className="h-8 max-w-56 rounded border border-line bg-canvas px-2 text-sm"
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
      <main className="px-6 pb-16 pt-16">
        {switching ? <p className="text-sm text-muted">Trocando de organização…</p> : children}
      </main>
    </div>
  );
}
