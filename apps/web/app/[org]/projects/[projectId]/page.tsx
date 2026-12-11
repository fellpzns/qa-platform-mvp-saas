'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import type { ProjectItem } from '@/lib/types';
import { RoleBadge } from '@/components/RoleBadge';

export default function ProjectPage() {
  const params = useParams<{ projectId: string }>();
  const [project, setProject] = useState<ProjectItem | null>(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setBlocked(false);
    setProject(null);
    void api<ProjectItem>(`/projects/${params.projectId}`)
      .then((data) => {
        if (!cancelled) setProject(data);
      })
      .catch((error: unknown) => {
        if (!cancelled && error instanceof ApiError) setBlocked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [params.projectId]);

  if (blocked) {
    return (
      <section data-testid="project-blocked" className="max-w-xl rounded-lg border border-line bg-panel px-5 py-8">
        <h1 className="text-lg font-semibold">Não encontramos este projeto.</h1>
        <p className="mt-2 text-sm text-muted">
          Ele não existe nesta organização ou você não tem acesso. O vínculo precisa ser concedido
          explicitamente.
        </p>
      </section>
    );
  }

  if (!project) return <p className="text-sm text-muted">Carregando projeto…</p>;

  return (
    <section>
      <p className="font-mono text-xs text-muted">{project.code}</p>
      <div className="mt-1 flex items-center gap-3">
        <h1 className="text-xl font-semibold">{project.name}</h1>
        <RoleBadge role={project.role} />
      </div>
      <p className="mt-3 max-w-2xl text-sm text-muted">{project.description}</p>
    </section>
  );
}
