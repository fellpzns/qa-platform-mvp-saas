'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Modal } from '@/components/Modal';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { canArchiveProject, canEditProject, SPRINT_STATUS_LABEL } from '@/lib/labels';
import type { EnvironmentItem, ProjectItem, SprintItem, SprintStatus } from '@/lib/types';

type Tab = 'geral' | 'ambientes' | 'sprints';

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

const fieldClass =
  'mt-1 h-9 w-full rounded border border-line bg-canvas px-2 text-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60';

export default function SettingsPage() {
  const params = useParams<{ org: string; code: string }>();
  const router = useRouter();
  const { me } = useAuth();
  const [tab, setTab] = useState<Tab>('geral');
  const [project, setProject] = useState<ProjectItem | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [environments, setEnvironments] = useState<EnvironmentItem[]>([]);
  const [sprints, setSprints] = useState<SprintItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [envForm, setEnvForm] = useState<{
    id?: string;
    name: string;
    slug: string;
    baseUrl: string;
    isDefault: boolean;
    slugTouched: boolean;
  } | null>(null);
  const [sprintForm, setSprintForm] = useState<{
    id?: string;
    name: string;
    goal: string;
    startDate: string;
    endDate: string;
    status: SprintStatus;
    externalId: string;
  } | null>(null);
  const [confirmCode, setConfirmCode] = useState('');
  const [archiving, setArchiving] = useState(false);

  const canEdit = canEditProject(project?.role) && !project?.archivedAt;
  const canArchive = canArchiveProject(me?.activeTenant?.role);

  async function load(code = params.code) {
    const next = await api<ProjectItem>(`/projects/code/${encodeURIComponent(code)}`);
    setProject(next);
    setName(next.name);
    setDescription(next.description ?? '');
    const [envData, sprintData] = await Promise.all([
      api<{ environments: EnvironmentItem[] }>(`/projects/${next.id}/environments`),
      api<{ sprints: SprintItem[] }>(`/projects/${next.id}/sprints`),
    ]);
    setEnvironments(envData.environments);
    setSprints(sprintData.sprints);
  }

  useEffect(() => {
    void load().catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : 'Não foi possível carregar o projeto');
    });
  }, [params.code, me?.activeTenant?.id]);

  async function saveProject(event: FormEvent) {
    event.preventDefault();
    if (!project) return;
    setError(null);
    try {
      await api(`/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name, description: description.trim() ? description : null }),
      });
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível salvar');
    }
  }

  async function saveEnvironment(event: FormEvent) {
    event.preventDefault();
    if (!project || !envForm) return;
    setError(null);
    const payload = envForm.id
      ? { name: envForm.name, baseUrl: envForm.baseUrl, isDefault: envForm.isDefault }
      : {
          name: envForm.name,
          slug: envForm.slug,
          baseUrl: envForm.baseUrl,
          isDefault: envForm.isDefault,
        };
    try {
      await api(`/projects/${project.id}/environments${envForm.id ? `/${envForm.id}` : ''}`, {
        method: envForm.id ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      setEnvForm(null);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível salvar o ambiente');
    }
  }

  async function saveSprint(event: FormEvent) {
    event.preventDefault();
    if (!project || !sprintForm) return;
    setError(null);
    const payload = {
      name: sprintForm.name,
      goal: sprintForm.goal.trim() ? sprintForm.goal.trim() : null,
      startDate: sprintForm.startDate,
      endDate: sprintForm.endDate,
      status: sprintForm.status,
      externalId: sprintForm.externalId.trim() ? sprintForm.externalId.trim() : null,
    };
    try {
      await api(`/projects/${project.id}/sprints${sprintForm.id ? `/${sprintForm.id}` : ''}`, {
        method: sprintForm.id ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      setSprintForm(null);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível salvar a sprint');
    }
  }

  async function archive(event: FormEvent) {
    event.preventDefault();
    if (!project || confirmCode !== project.code) return;
    await api(`/projects/${project.id}/archive`, { method: 'POST' });
    router.push(`/${params.org}/projects`);
  }

  if (!project) return <p className="px-6 py-6 text-sm text-muted">Carregando configurações…</p>;

  return (
    <div className="min-h-0 flex-1 overflow-auto px-6 py-6">
      <div
        role="tablist"
        aria-label="Configurações do projeto"
        className="flex gap-2 border-b border-line"
      >
        {(
          [
            ['geral', 'Geral'],
            ['ambientes', 'Ambientes'],
            ['sprints', 'Sprints'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            data-testid={`tab-${id}`}
            className={`border-b-2 px-3 py-2 text-sm ${tab === id ? 'border-brand text-ink' : 'border-transparent text-muted'}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {project.archivedAt ? (
        <p className="mt-4 text-sm text-muted" role="status">
          Este projeto está arquivado e não aceita alterações.
          {canArchive ? (
            <button
              type="button"
              className="ml-3 text-brand hover:underline"
              onClick={() =>
                void api(`/projects/${project.id}/unarchive`, { method: 'POST' }).then(() => load())
              }
            >
              Restaurar projeto
            </button>
          ) : null}
        </p>
      ) : !canEdit ? (
        <p className="mt-4 text-sm text-muted">
          Você pode consultar estes dados. Alterações ficam com o QA Lead, o administrador ou o
          proprietário.
        </p>
      ) : null}
      {error ? <p className="mt-4 text-sm text-fail">{error}</p> : null}

      {tab === 'geral' ? (
        <form className="mt-6 max-w-xl space-y-4" onSubmit={(event) => void saveProject(event)}>
          <label className="block text-sm">
            Código
            <input value={project.code} readOnly className={`${fieldClass} font-mono`} />
          </label>
          <label className="block text-sm" htmlFor="settings-name">
            Nome
            <input
              id="settings-name"
              value={name}
              disabled={!canEdit}
              className={fieldClass}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="block text-sm" htmlFor="settings-description">
            Descrição
            <textarea
              id="settings-description"
              value={description}
              disabled={!canEdit}
              rows={4}
              className="mt-1 w-full rounded border border-line bg-canvas px-2 py-1.5 text-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          {canEdit ? (
            <button type="submit" className="h-9 rounded bg-brand px-3 text-sm text-white">
              Salvar
            </button>
          ) : null}
          {canArchive && !project.archivedAt ? (
            <div className="border-t border-line pt-4">
              <h2 className="text-sm font-semibold">Arquivar projeto</h2>
              <p className="mt-1 text-sm text-muted">
                O projeto deixa a lista ativa. Os dados permanecem.
              </p>
              <button
                type="button"
                className="mt-3 h-9 rounded border border-fail px-3 text-sm text-fail"
                onClick={() => setArchiving(true)}
              >
                Arquivar
              </button>
            </div>
          ) : null}
        </form>
      ) : null}

      {tab === 'ambientes' ? (
        <section className="mt-6">
          {canEdit ? (
            <button
              type="button"
              data-testid="new-environment"
              className="h-9 rounded bg-brand px-3 text-sm text-white"
              onClick={() =>
                setEnvForm({
                  name: '',
                  slug: '',
                  baseUrl: '',
                  isDefault: environments.length === 0,
                  slugTouched: false,
                })
              }
            >
              Novo ambiente
            </button>
          ) : null}
          <div className="mt-4 overflow-hidden rounded-lg border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-subtle text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-2 font-medium">Nome</th>
                  <th className="px-4 py-2 font-medium">Identificador</th>
                  <th className="px-4 py-2 font-medium">URL</th>
                  <th className="px-4 py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {environments.map((environment) => (
                  <tr
                    key={environment.id}
                    data-testid={`environment-${environment.slug}`}
                    className="border-t border-line"
                  >
                    <td className="px-4 py-3">
                      {environment.name}
                      {environment.isDefault ? (
                        <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted">
                          Padrão
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{environment.slug}</td>
                    <td className="px-4 py-3">
                      {environment.baseUrl ? (
                        <a
                          href={environment.baseUrl}
                          className="text-brand hover:underline"
                          target="_blank"
                          rel="noreferrer"
                        >
                          {environment.baseUrl}
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canEdit ? (
                        <span className="space-x-3">
                          <button
                            type="button"
                            className="text-xs text-muted hover:text-ink"
                            onClick={() =>
                              setEnvForm({
                                id: environment.id,
                                name: environment.name,
                                slug: environment.slug,
                                baseUrl: environment.baseUrl ?? '',
                                isDefault: environment.isDefault,
                                slugTouched: true,
                              })
                            }
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="text-xs text-fail"
                            onClick={() =>
                              void api(`/projects/${project.id}/environments/${environment.id}`, {
                                method: 'DELETE',
                              }).then(() => load())
                            }
                          >
                            Excluir
                          </button>
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
                {environments.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-muted">
                      Nenhum ambiente neste projeto.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === 'sprints' ? (
        <section className="mt-6">
          {canEdit ? (
            <button
              type="button"
              data-testid="new-sprint"
              className="h-9 rounded bg-brand px-3 text-sm text-white"
              onClick={() =>
                setSprintForm({
                  name: '',
                  goal: '',
                  startDate: '2026-12-01',
                  endDate: '2026-12-14',
                  status: 'PLANNED',
                  externalId: '',
                })
              }
            >
              Nova sprint
            </button>
          ) : null}
          <div className="mt-4 space-y-2">
            {sprints.map((sprint) => (
              <article
                key={sprint.id}
                data-testid={`sprint-${sprint.id}`}
                className="rounded-lg border border-line bg-panel px-4 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-medium">{sprint.name}</h2>
                      <span className="rounded border border-line px-1.5 py-0.5 text-[10px] uppercase tracking-wide">
                        {SPRINT_STATUS_LABEL[sprint.status]}
                      </span>
                      {sprint.status === 'ACTIVE' ? (
                        <span className="text-[10px] uppercase tracking-wide text-muted">
                          fixada no topo
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      {sprint.startDate} — {sprint.endDate}
                      {sprint.externalId ? (
                        <span className="ml-2 font-mono text-xs">{sprint.externalId}</span>
                      ) : null}
                    </p>
                    {sprint.goal ? <p className="mt-1 text-sm">{sprint.goal}</p> : null}
                  </div>
                  {canEdit ? (
                    <div className="space-x-3 text-xs">
                      <button
                        type="button"
                        className="text-muted hover:text-ink"
                        onClick={() =>
                          setSprintForm({
                            id: sprint.id,
                            name: sprint.name,
                            goal: sprint.goal ?? '',
                            startDate: sprint.startDate,
                            endDate: sprint.endDate,
                            status: sprint.status,
                            externalId: sprint.externalId ?? '',
                          })
                        }
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="text-fail"
                        onClick={() =>
                          void api(`/projects/${project.id}/sprints/${sprint.id}`, {
                            method: 'DELETE',
                          }).then(() => load())
                        }
                      >
                        Excluir
                      </button>
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
            {sprints.length === 0 ? (
              <p className="text-sm text-muted">Nenhuma sprint neste projeto.</p>
            ) : null}
          </div>
        </section>
      ) : null}

      {envForm ? (
        <Modal
          title={envForm.id ? 'Editar ambiente' : 'Novo ambiente'}
          onClose={() => setEnvForm(null)}
        >
          <form className="space-y-3" onSubmit={(event) => void saveEnvironment(event)}>
            <label className="block text-sm" htmlFor="environment-name">
              Nome do ambiente
              <input
                id="environment-name"
                data-testid="environment-name"
                value={envForm.name}
                className={fieldClass}
                onChange={(event) => {
                  const nextName = event.target.value;
                  setEnvForm({
                    ...envForm,
                    name: nextName,
                    slug: envForm.id || envForm.slugTouched ? envForm.slug : slugify(nextName),
                  });
                }}
              />
            </label>
            <label className="block text-sm" htmlFor="environment-slug">
              Identificador
              <input
                id="environment-slug"
                data-testid="environment-slug"
                value={envForm.slug}
                disabled={Boolean(envForm.id)}
                className={`${fieldClass} font-mono`}
                onChange={(event) =>
                  setEnvForm({ ...envForm, slug: slugify(event.target.value), slugTouched: true })
                }
              />
            </label>
            <label className="block text-sm" htmlFor="environment-url">
              URL base
              <input
                id="environment-url"
                data-testid="environment-url"
                value={envForm.baseUrl}
                placeholder="https://"
                className={fieldClass}
                onChange={(event) => setEnvForm({ ...envForm, baseUrl: event.target.value })}
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={envForm.isDefault}
                onChange={(event) => setEnvForm({ ...envForm, isDefault: event.target.checked })}
              />
              Ambiente padrão
            </label>
            <div className="flex justify-end">
              <button
                type="submit"
                data-testid="environment-submit"
                className="h-9 rounded bg-brand px-3 text-sm text-white"
              >
                Salvar ambiente
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {sprintForm ? (
        <Modal
          title={sprintForm.id ? 'Editar sprint' : 'Nova sprint'}
          onClose={() => setSprintForm(null)}
        >
          <form className="space-y-3" onSubmit={(event) => void saveSprint(event)}>
            <label className="block text-sm" htmlFor="sprint-name">
              Nome da sprint
              <input
                id="sprint-name"
                data-testid="sprint-name"
                value={sprintForm.name}
                className={fieldClass}
                onChange={(event) => setSprintForm({ ...sprintForm, name: event.target.value })}
              />
            </label>
            <label className="block text-sm" htmlFor="sprint-goal">
              Objetivo
              <input
                id="sprint-goal"
                value={sprintForm.goal}
                className={fieldClass}
                onChange={(event) => setSprintForm({ ...sprintForm, goal: event.target.value })}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm" htmlFor="sprint-start">
                Início
                <input
                  id="sprint-start"
                  data-testid="sprint-start"
                  type="date"
                  value={sprintForm.startDate}
                  className={fieldClass}
                  onChange={(event) =>
                    setSprintForm({ ...sprintForm, startDate: event.target.value })
                  }
                />
              </label>
              <label className="block text-sm" htmlFor="sprint-end">
                Fim
                <input
                  id="sprint-end"
                  data-testid="sprint-end"
                  type="date"
                  value={sprintForm.endDate}
                  className={fieldClass}
                  onChange={(event) =>
                    setSprintForm({ ...sprintForm, endDate: event.target.value })
                  }
                />
              </label>
            </div>
            <label className="block text-sm" htmlFor="sprint-status">
              Status
              <select
                id="sprint-status"
                data-testid="sprint-status"
                value={sprintForm.status}
                className={fieldClass}
                onChange={(event) =>
                  setSprintForm({ ...sprintForm, status: event.target.value as SprintStatus })
                }
              >
                <option value="PLANNED">Planejada</option>
                <option value="ACTIVE">Ativa</option>
                <option value="CLOSED">Encerrada</option>
              </select>
            </label>
            <label className="block text-sm" htmlFor="sprint-external">
              ID externo (Jira)
              <input
                id="sprint-external"
                data-testid="sprint-external"
                value={sprintForm.externalId}
                className={`${fieldClass} font-mono`}
                onChange={(event) =>
                  setSprintForm({ ...sprintForm, externalId: event.target.value })
                }
              />
            </label>
            <div className="flex justify-end">
              <button
                type="submit"
                data-testid="sprint-submit"
                className="h-9 rounded bg-brand px-3 text-sm text-white"
              >
                Salvar sprint
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {archiving ? (
        <Modal title="Arquivar projeto" onClose={() => setArchiving(false)}>
          <form className="space-y-3" onSubmit={(event) => void archive(event)}>
            <p className="text-sm text-muted">
              Digite <span className="font-mono text-ink">{project.code}</span> para confirmar.
            </p>
            <input
              aria-label="Confirme o código do projeto"
              value={confirmCode}
              className={`${fieldClass} font-mono uppercase`}
              onChange={(event) => setConfirmCode(event.target.value.toUpperCase())}
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={confirmCode !== project.code}
                className="h-9 rounded bg-fail px-3 text-sm text-white disabled:opacity-50"
              >
                Arquivar projeto
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
