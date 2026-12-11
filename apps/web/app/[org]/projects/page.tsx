'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { Modal } from '@/components/Modal';
import { RoleBadge } from '@/components/RoleBadge';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { canArchiveProject } from '@/lib/labels';
import type { ProjectItem } from '@/lib/types';

export default function ProjectsPage() {
  const params = useParams<{ org: string }>();
  const { me } = useAuth();
  const [projects, setProjects] = useState<ProjectItem[] | null>(null);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [archiving, setArchiving] = useState<ProjectItem | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const org = params.org;
  const canManage = canArchiveProject(me?.activeTenant?.role);

  async function load(archived = includeArchived) {
    const query = archived ? '?includeArchived=true' : '';
    const data = await api<{ projects: ProjectItem[] }>(`/projects${query}`);
    setProjects(data.projects);
  }

  useEffect(() => {
    let cancelled = false;
    setProjects(null);
    const query = includeArchived ? '?includeArchived=true' : '';
    void api<{ projects: ProjectItem[] }>(`/projects${query}`).then((data) => {
      if (!cancelled) setProjects(data.projects);
    });
    return () => {
      cancelled = true;
    };
  }, [me?.activeTenant?.id, includeArchived]);

  async function createProject(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await api('/projects', {
        method: 'POST',
        body: JSON.stringify({
          code,
          name,
          description: description.trim() ? description.trim() : undefined,
        }),
      });
      setCreating(false);
      setCode('');
      setName('');
      setDescription('');
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível criar o projeto');
    } finally {
      setPending(false);
    }
  }

  async function archiveProject(event: FormEvent) {
    event.preventDefault();
    if (!archiving || confirmCode !== archiving.code) return;
    setPending(true);
    setError(null);
    try {
      await api(`/projects/${archiving.id}/archive`, { method: 'POST' });
      setArchiving(null);
      setConfirmCode('');
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível arquivar o projeto');
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Projetos</h1>
          <p className="mt-1 text-sm text-muted">
            Projetos visíveis para você em {me?.activeTenant?.name}.
          </p>
        </div>
        {canManage ? (
          <button
            type="button"
            data-testid="new-project"
            className="h-9 rounded bg-brand px-3 text-sm text-white"
            onClick={() => {
              setError(null);
              setCreating(true);
            }}
          >
            + Novo projeto
          </button>
        ) : null}
      </div>
      {canManage ? (
        <label className="mt-4 flex items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(event) => setIncludeArchived(event.target.checked)}
          />
          Mostrar arquivados
        </label>
      ) : null}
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
                <th className="px-4 py-2 font-medium">Casos</th>
                <th className="px-4 py-2 font-medium">Execuções ativas</th>
                <th className="px-4 py-2 font-medium">Papel</th>
                <th className="px-4 py-2 font-medium">Ações</th>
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
                  <td className="px-4 py-3 font-mono text-xs tracking-wide">
                    <Link href={`/${org}/p/${project.code}/cases`} className="hover:text-brand">
                      {project.code}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {project.name}
                    {project.archivedAt ? (
                      <span className="ml-2 text-xs uppercase tracking-wide text-muted">
                        Arquivado
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{project.testCaseCount}</td>
                  <td className="px-4 py-3 tabular-nums">{project.activeRunCount}</td>
                  <td className="px-4 py-3">
                    <RoleBadge role={project.role} />
                  </td>
                  <td className="px-4 py-3">
                    {canManage && !project.archivedAt ? (
                      <button
                        type="button"
                        className="text-xs text-fail hover:underline"
                        onClick={() => {
                          setError(null);
                          setConfirmCode('');
                          setArchiving(project);
                        }}
                      >
                        Arquivar
                      </button>
                    ) : null}
                    {canManage && project.archivedAt ? (
                      <button
                        type="button"
                        className="text-xs text-brand hover:underline"
                        onClick={() =>
                          void api(`/projects/${project.id}/unarchive`, { method: 'POST' }).then(
                            () => load(),
                          )
                        }
                      >
                        Restaurar
                      </button>
                    ) : null}
                    {!canManage ? <span className="text-xs text-muted">—</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {creating ? (
        <Modal
          title="Novo projeto"
          testId="new-project-dialog"
          onClose={() => {
            setCreating(false);
            setError(null);
          }}
        >
          <form className="space-y-3" onSubmit={(event) => void createProject(event)}>
            <label className="block text-sm" htmlFor="project-code">
              Código
              <input
                id="project-code"
                data-testid="project-code"
                value={code}
                maxLength={10}
                autoComplete="off"
                className="mt-1 h-9 w-full rounded border border-line bg-canvas px-2 font-mono uppercase tracking-wide outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                onChange={(event) =>
                  setCode(
                    event.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, '')
                      .slice(0, 10),
                  )
                }
              />
            </label>
            {error ? (
              <p data-testid="project-code-error" className="text-sm text-fail">
                {error}
              </p>
            ) : (
              <p className="text-xs text-muted">De 2 a 10 letras ou números. Ex.: FSBC</p>
            )}
            <label className="block text-sm" htmlFor="project-name">
              Nome
              <input
                id="project-name"
                data-testid="project-name"
                value={name}
                required
                className="mt-1 h-9 w-full rounded border border-line bg-canvas px-2 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="block text-sm" htmlFor="project-description">
              Descrição
              <textarea
                id="project-description"
                value={description}
                rows={3}
                className="mt-1 w-full rounded border border-line bg-canvas px-2 py-1.5 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                className="h-9 rounded border border-line px-3 text-sm"
                onClick={() => setCreating(false)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                data-testid="project-submit"
                disabled={pending || code.length < 2 || name.trim().length === 0}
                className="h-9 rounded bg-brand px-3 text-sm text-white disabled:opacity-50"
              >
                Criar projeto
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {archiving ? (
        <Modal
          title="Arquivar projeto"
          testId="archive-dialog"
          onClose={() => {
            setArchiving(null);
            setError(null);
          }}
        >
          <form className="space-y-3" onSubmit={(event) => void archiveProject(event)}>
            <p className="text-sm text-muted">
              O projeto sai da lista ativa e os dados permanecem. Digite{' '}
              <span className="font-mono text-ink">{archiving.code}</span> para confirmar.
            </p>
            <input
              data-testid="archive-confirm"
              aria-label="Confirme o código do projeto"
              value={confirmCode}
              className="h-9 w-full rounded border border-line bg-canvas px-2 font-mono uppercase outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              onChange={(event) => setConfirmCode(event.target.value.toUpperCase())}
            />
            {error ? <p className="text-sm text-fail">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="h-9 rounded border border-line px-3 text-sm"
                onClick={() => setArchiving(null)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                data-testid="archive-submit"
                disabled={pending || confirmCode !== archiving.code}
                className="h-9 rounded bg-fail px-3 text-sm text-white disabled:opacity-50"
              >
                Arquivar projeto
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
