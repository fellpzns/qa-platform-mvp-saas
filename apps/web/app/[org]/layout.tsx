'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { pendingOrg } from '@/lib/navigation';
import type { AuthProfile } from '@/lib/types';

export default function OrgLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ org: string }>();
  const org = params.org;
  const router = useRouter();
  const { me, loading, setMe } = useAuth();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!me) {
      router.replace('/login');
      return;
    }
    if (me.activeTenant?.slug === org) {
      setReady(true);
      return;
    }
    if (pendingOrg && pendingOrg === me.activeTenant?.slug) {
      setReady(false);
      return;
    }
    const target = me.tenants.find((tenant) => tenant.slug === org);
    if (!target) {
      router.replace('/orgs?choose=1');
      return;
    }
    let cancelled = false;
    setReady(false);
    void api<AuthProfile>('/auth/switch-tenant', {
      method: 'POST',
      body: JSON.stringify({ tenantId: target.id }),
    }).then((next) => {
      if (cancelled) return;
      setMe(next);
      setReady(true);
      router.refresh();
    });
    return () => {
      cancelled = true;
    };
  }, [loading, me, org, router, setMe]);

  if (!ready || !me?.activeTenant || me.activeTenant.slug !== org) {
    return (
      <main className="grid min-h-screen place-items-center text-sm text-muted">
        Carregando organização…
      </main>
    );
  }

  return (
    <AppShell profile={me} onProfile={setMe}>
      {children}
    </AppShell>
  );
}
