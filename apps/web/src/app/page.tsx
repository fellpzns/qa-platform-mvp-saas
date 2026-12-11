'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/lib/auth';

export default function HomePage() {
  const { me, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    router.replace(me ? '/orgs' : '/login');
  }, [loading, me, router]);

  return <main className="grid min-h-screen place-items-center text-sm text-muted">Carregando…</main>;
}
