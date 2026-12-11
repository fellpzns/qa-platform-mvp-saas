'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { markPendingOrg } from '@/lib/navigation';
import type { AuthProfile } from '@/lib/types';
import { RoleBadge } from '@/components/RoleBadge';
import { ThemeToggle } from '@/components/ThemeToggle';

function OrgChooser() {
  const { me, loading, setMe } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const choose = params.get('choose') === '1';

  useEffect(() => {
    if (loading) return;
    if (!me) {
      router.replace('/login');
      return;
    }
    const only = me.tenants[0];
    if (me.tenants.length === 1 && only && !choose) {
      router.replace(`/${only.slug}/projects`);
    }
  }, [loading, me, choose, router]);

  async function open(tenantId: string, slug: string) {
    markPendingOrg(slug);
    if (me?.activeTenant?.id !== tenantId) {
      const next = await api<AuthProfile>('/auth/switch-tenant', {
        method: 'POST',
        body: JSON.stringify({ tenantId }),
      });
      setMe(next);
    }
    router.push(`/${slug}/projects`);
    router.refresh();
  }

  if (loading || !me || (me.tenants.length === 1 && !choose)) {
    return <p className="text-sm text-muted">Carregando organizações…</p>;
  }

  return (
    <div className="mx-auto w-full max-w-xl">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Suas organizações</h1>
          <p className="text-sm text-muted">Escolha onde você quer trabalhar.</p>
        </div>
        <ThemeToggle />
      </div>
      <ul className="space-y-3">
        {me.tenants.map((tenant) => (
          <li key={tenant.id}>
            <button
              type="button"
              data-testid={`org-card-${tenant.slug}`}
              onClick={() => void open(tenant.id, tenant.slug)}
              className="flex w-full items-center justify-between rounded-lg border border-line bg-panel px-4 py-3 text-left hover:border-brand"
            >
              <span>
                <span className="block font-medium">{tenant.name}</span>
                <span className="font-mono text-xs text-muted">{tenant.slug}</span>
              </span>
              <span className="flex items-center gap-3">
                <span className="text-xs text-muted">
                  {tenant.projectCount} {tenant.projectCount === 1 ? 'projeto' : 'projetos'}
                </span>
                <RoleBadge role={tenant.role} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function OrgsPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-4">
      <Suspense fallback={<p className="text-sm text-muted">Carregando organizações…</p>}>
        <OrgChooser />
      </Suspense>
    </main>
  );
}
