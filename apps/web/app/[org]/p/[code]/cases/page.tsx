'use client';

import { useParams } from 'next/navigation';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Modal } from '@/components/Modal';
import { SuiteTree } from '@/components/suites/SuiteTree';
import { ApiError, api } from '@/lib/api';
import { canEditSuites } from '@/lib/labels';
import type { ProjectItem, SuiteItem } from '@/lib/types';

function blockedIds(suites: SuiteItem[], suiteId: string): Set<string> {
  const children = new Map<string, string[]>();
  for (const suite of suites) {
    if (!suite.parentId) continue;
    const list = children.get(suite.parentId) ?? [];
    list.push(suite.id);
    children.set(suite.parentId, list);
  }
  const blocked = new Set<string>([suiteId]);
  const stack = [suiteId];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    for (const child of children.get(current) ?? []) {
      if (!blocked.has(child)) {
        blocked.add(child);
        stack.push(child);
      }
    }
  }
  return blocked;
}

export default function CasesPage() {
  const params = useParams<{ code: string }>();
  const [project, setProject] = useState<ProjectItem | null>(null);
  const [suites, setSuites] = useState<SuiteItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ parentId: string | null; name: string } | null>(null);
  const [renaming, setRenaming] = useState<SuiteItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [moving, setMoving] = useState<SuiteItem | null>(null);
  const [moveParent, setMoveParent] = useState('');
  const [movePosition, setMovePosition] = useState('0');
  const [removing, setRemoving] = useState<SuiteItem | null>(null);

  const canEdit = canEditSuites(project?.role);

  async function loadSuites(projectId: string, preferId?: string | null) {
    const data = await api<{ suites: SuiteItem[] }>(`/projects/${projectId}/suites`);
    setSuites(data.suites);
    setSelectedId((current) => {
      const next = preferId ?? current;
      if (next && data.suites.some((suite) => suite.id === next)) return next;
      return data.suites[0]?.id ?? null;
    });
  }

  useEffect(() => {
    let cancelled = false;
    void api<ProjectItem>(`/projects/code/${encodeURIComponent(params.code)}`).then(
      async (next) => {
        if (cancelled) return;
        setProject(next);
        const data = await api<{ suites: SuiteItem[] }>(`/projects/${next.id}/suites`);
        if (cancelled) return;
        setSuites(data.suites);
        setSelectedId((current) => current ?? data.suites[0]?.id ?? null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [params.code]);

  const selected = suites.find((suite) => suite.id === selectedId) ?? null;
  const path = useMemo(() => {
    if (!selected) return [];
    const byId = new Map(suites.map((suite) => [suite.id, suite]));
    const names: string[] = [];
    let current: SuiteItem | undefined = selected;
    const seen = new Set<string>();
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      names.unshift(current.name);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return names;
  }, [selected, suites]);

  async function createSuite(event: FormEvent) {
    event.preventDefault();
    if (!project || !draft) return;
    setError(null);
    try {
      const created = await api<SuiteItem>(`/projects/${project.id}/suites`, {
        method: 'POST',
        body: JSON.stringify({ name: draft.name, parentId: draft.parentId }),
      });
      setDraft(null);
      await loadSuites(project.id, created.id);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível criar a suíte');
    }
  }

  async function renameSuite(event: FormEvent) {
    event.preventDefault();
    if (!project || !renaming) return;
    setError(null);
    try {
      await api(`/projects/${project.id}/suites/${renaming.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: renameValue }),
      });
      setRenaming(null);
      await loadSuites(project.id, renaming.id);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível renomear a suíte');
    }
  }

  async function moveSuite(event: FormEvent) {
    event.preventDefault();
    if (!project || !moving) return;
    setError(null);
    try {
      await api(`/projects/${project.id}/suites/${moving.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ parentId: moveParent || null, position: Number(movePosition) }),
      });
      setMoving(null);
      await loadSuites(project.id, moving.id);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível mover a suíte');
    }
  }

  async function deleteSuite() {
    if (!project || !removing) return;
    setError(null);
    try {
      await api(`/projects/${project.id}/suites/${removing.id}`, { method: 'DELETE' });
      setRemoving(null);
      await loadSuites(project.id, removing.parentId);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível excluir a suíte');
    }
  }

  const moveOptions = moving
    ? suites.filter((suite) => !blockedIds(suites, moving.id).has(suite.id))
    : [];

  return (
    <div className="flex min-h-0 flex-1">
      <SuiteTree
        suites={suites}
        selectedId={selectedId}
        canEdit={canEdit}
        onSelect={setSelectedId}
        onCreate={(parentId) => setDraft({ parentId, name: '' })}
        onRename={(suite) => {
          setRenameValue(suite.name);
          setRenaming(suite);
        }}
        onMove={(suite) => {
          setMoveParent(suite.parentId ?? '');
          setMovePosition(String(suite.position));
          setMoving(suite);
        }}
        onDelete={setRemoving}
        onReorder={async (suiteId, parentId, position) => {
          if (!project) return;
          setError(null);
          try {
            await api(`/projects/${project.id}/suites/${suiteId}`, {
              method: 'PATCH',
              body: JSON.stringify({ parentId, position }),
            });
            await loadSuites(project.id, suiteId);
          } catch (caught) {
            setError(
              caught instanceof ApiError ? caught.message : 'Não foi possível mover a suíte',
            );
          }
        }}
      />
      <section className="min-w-0 flex-1 overflow-auto px-6 py-5">
        {error ? (
          <p role="alert" className="mb-4 text-sm text-fail">
            {error}
          </p>
        ) : null}
        {!selected ? (
          <div className="max-w-lg">
            <h1 className="text-lg font-semibold">Casos & suítes</h1>
            <p className="mt-2 text-sm text-muted">
              Selecione uma suíte para ver o resumo dos casos.
            </p>
          </div>
        ) : (
          <div className="max-w-3xl">
            <p className="font-mono text-xs text-muted">{path.join(' / ')}</p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight">{selected.name}</h1>
            <p className="mt-2 text-sm text-muted">{selected.description || 'Sem descrição.'}</p>
            <p className="mt-4 text-sm">
              <span className="font-mono tabular-nums">{selected.testCaseCount}</span> casos nesta
              suíte
            </p>
            <div className="mt-6 overflow-hidden rounded-lg border border-line">
              <table className="w-full text-left text-sm">
                <thead className="bg-subtle text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2 font-medium">Código</th>
                    <th className="px-4 py-2 font-medium">Título</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td colSpan={2} className="px-4 py-8 text-sm text-muted">
                      Os casos desta suíte aparecerão aqui.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {draft ? (
        <Modal
          title={draft.parentId ? 'Nova sub-suíte' : 'Nova suíte'}
          onClose={() => setDraft(null)}
        >
          <form className="space-y-3" onSubmit={(event) => void createSuite(event)}>
            <label className="block text-sm" htmlFor="suite-name">
              Nome da suíte
              <input
                id="suite-name"
                data-testid="suite-name"
                value={draft.name}
                autoFocus
                className="mt-1 h-9 w-full rounded border border-line bg-canvas px-2 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            </label>
            <div className="flex justify-end">
              <button
                type="submit"
                data-testid="suite-submit"
                className="h-9 rounded bg-brand px-3 text-sm text-white"
                disabled={!draft.name.trim()}
              >
                Criar suíte
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {renaming ? (
        <Modal title="Renomear suíte" onClose={() => setRenaming(null)}>
          <form className="space-y-3" onSubmit={(event) => void renameSuite(event)}>
            <label className="block text-sm" htmlFor="rename-suite">
              Nome
              <input
                id="rename-suite"
                value={renameValue}
                className="mt-1 h-9 w-full rounded border border-line bg-canvas px-2"
                onChange={(event) => setRenameValue(event.target.value)}
              />
            </label>
            <div className="flex justify-end">
              <button type="submit" className="h-9 rounded bg-brand px-3 text-sm text-white">
                Salvar
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {moving ? (
        <Modal title="Mover suíte" testId="move-dialog" onClose={() => setMoving(null)}>
          <form className="space-y-3" onSubmit={(event) => void moveSuite(event)}>
            <label className="block text-sm" htmlFor="move-parent">
              Destino
              <select
                id="move-parent"
                data-testid="move-parent"
                value={moveParent}
                className="mt-1 h-9 w-full rounded border border-line bg-canvas px-2"
                onChange={(event) => setMoveParent(event.target.value)}
              >
                <option value="">Raiz</option>
                {moveOptions.map((suite) => (
                  <option key={suite.id} value={suite.id}>
                    {suite.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm" htmlFor="move-position">
              Posição
              <input
                id="move-position"
                data-testid="move-position"
                type="number"
                min={0}
                value={movePosition}
                className="mt-1 h-9 w-full rounded border border-line bg-canvas px-2"
                onChange={(event) => setMovePosition(event.target.value)}
              />
            </label>
            <div className="flex justify-end">
              <button
                type="submit"
                data-testid="move-submit"
                className="h-9 rounded bg-brand px-3 text-sm text-white"
              >
                Mover
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {removing ? (
        <Modal title="Excluir suíte" onClose={() => setRemoving(null)}>
          <p className="text-sm text-muted">
            {removing.name} será excluída. As sub-suítes sobem um nível.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              className="h-9 rounded border border-line px-3 text-sm"
              onClick={() => setRemoving(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="h-9 rounded bg-fail px-3 text-sm text-white"
              onClick={() => void deleteSuite()}
            >
              Excluir
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
