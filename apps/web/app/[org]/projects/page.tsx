'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { ProjectItem } from '@/lib/types';
import { RoleBadge } from '@/components/RoleBadge';

export default function ProjectsPage() {
  const { me } = useAuth();
  const [projects, setProjects] = useState<ProjectItem[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    setProjects(null);
    void api<{ projects: ProjectItem[] }>('/projects').then((data) => {
      if (!cancelled) setProjects(data.projects);
    });
    return () => {
      cancelled = true;
    };
  }, [me?.activeTenant?.id]);

  return (
    <section>
      <h1 className="text-xl font-semibold">Projetos</h1>
      <p className="mt-1 text-sm text-muted">
        Projetos visíveis para você em {me?.activeTenant?.name}.
      </p>
      {projects === null ? <p className="mt-6 text-sm text-muted">Carregando projetos…</p> : null}
      {projects && projects.length === 0 ? (
        <div
          data-testid="projects-empty"
          className="mt-6 max-w-xl rounded-lg border border-dashed border-line bg-panel px-5 py-8"
        >
          <h2 className="font-medium">Nenhum projeto vinculado</h2>
          <p className="mt-2 text-sm text-muted">
            Você ainda não tem acesso a nenhum projeto nesta organização. O acesso é concedido
            individualmente por um Owner ou Admin — sem um vínculo explícito, o projeto não existe
            para você.
          </p>
        </div>
      ) : null}
      {projects && projects.length > 0 ? (
        <div className="mt-6 overflow-hidden rounded-lg border border-line bg-panel">
          <table className="w-full text-left text-sm">
            <thead className="bg-subtle text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Código</th>
                <th className="px-4 py-2 font-medium">Nome</th>
                <th className="px-4 py-2 font-medium">Descrição</th>
                <th className="px-4 py-2 font-medium">Papel</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => (
                <tr
                  key={project.id}
                  data-testid={`project-row-${project.code}`}
                  data-project-id={project.id}
                  className="border-t border-line"
                >
                  <td className="px-4 py-3 font-mono text-xs">{project.code}</td>
                  <td className="px-4 py-3">{project.name}</td>
                  <td className="px-4 py-3 text-muted">{project.description}</td>
                  <td className="px-4 py-3">
                    <RoleBadge role={project.role} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
