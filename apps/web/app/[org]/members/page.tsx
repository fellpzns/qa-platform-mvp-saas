'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { MemberItem, OrgRole, ProjectItem, ProjectRole } from '@/lib/types';
import { RoleBadge } from '@/components/RoleBadge';

const ORG_ROLES: OrgRole[] = ['OWNER', 'ADMIN', 'MEMBER'];

export default function MembersPage() {
  const { me } = useAuth();
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [query, setQuery] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const actorRole = me?.activeTenant?.role;
  const actorIsOwner = actorRole === 'OWNER';
  const allowed = actorRole === 'OWNER' || actorRole === 'ADMIN';

  async function load() {
    const [memberData, projectData] = await Promise.all([
      api<{ members: MemberItem[] }>('/members'),
      api<{ projects: ProjectItem[] }>('/projects'),
    ]);
    setMembers(memberData.members);
    setProjects(projectData.projects);
  }

  useEffect(() => {
    if (!allowed) return;
    void load().catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : 'Falha ao carregar membros');
    });
  }, [allowed, me?.activeTenant?.id]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return members;
    return members.filter(
      (member) =>
        member.name.toLowerCase().includes(needle) || member.email.toLowerCase().includes(needle),
    );
  }, [members, query]);

  const selected = members.find((member) => member.userId === selectedId) ?? null;

  if (!allowed) {
    return (
      <section className="max-w-xl rounded-lg border border-line bg-panel px-5 py-8">
        <h1 className="text-lg font-semibold">Acesso restrito</h1>
        <p className="mt-2 text-sm text-muted">Somente Owner e Admin podem gerenciar membros.</p>
      </section>
    );
  }

  async function changeOrgRole(member: MemberItem, role: OrgRole) {
    setError(null);
    try {
      await api(`/members/${member.userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível alterar o papel');
    }
  }

  async function changeProjectRole(member: MemberItem, projectId: string, value: string) {
    setError(null);
    try {
      if (!value) {
        await api(`/members/${member.userId}/projects/${projectId}`, { method: 'DELETE' });
      } else {
        await api(`/members/${member.userId}/projects/${projectId}`, {
          method: 'PUT',
          body: JSON.stringify({ role: value }),
        });
      }
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível atualizar o projeto');
    }
  }

  async function remove(member: MemberItem) {
    setError(null);
    try {
      await api(`/members/${member.userId}`, { method: 'DELETE' });
      setSelectedId(null);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível remover o membro');
    }
  }

  return (
    <section>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">Membros</h1>
          <p className="mt-1 text-sm text-muted">Papéis da organização e acesso por projeto.</p>
        </div>
        <button
          type="button"
          data-testid="invite-open"
          onClick={() => setInviteOpen(true)}
          className="h-9 rounded bg-brand px-3 text-sm font-medium text-white"
        >
          + Convidar membro
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-4 rounded border border-fail/30 bg-fail/10 px-3 py-2 text-sm text-fail">
          {error}
        </p>
      ) : null}
      <input
        data-testid="members-search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Buscar por nome ou e-mail"
        className="mt-4 h-10 w-full max-w-sm rounded border border-line bg-panel px-3"
      />
      <div className="mt-4 overflow-hidden rounded-lg border border-line bg-panel">
        <table className="w-full text-left text-sm">
          <thead className="bg-subtle text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Nome</th>
              <th className="px-4 py-2 font-medium">E-mail</th>
              <th className="px-4 py-2 font-medium">Papel</th>
              <th className="px-4 py-2 font-medium">Projetos</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((member) => (
              <tr
                key={member.userId}
                data-testid={`member-row-${member.email}`}
                className="cursor-pointer border-t border-line hover:bg-subtle"
                onClick={() => setSelectedId(member.userId)}
              >
                <td className="px-4 py-3 font-medium">{member.name}</td>
                <td className="px-4 py-3 text-muted">{member.email}</td>
                <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                  <select
                    aria-label={`Papel de ${member.name}`}
                    value={member.role}
                    disabled={member.role === 'OWNER' && !actorIsOwner}
                    onChange={(event) => void changeOrgRole(member, event.target.value as OrgRole)}
                    className="h-8 rounded border border-line bg-canvas px-2 disabled:opacity-60"
                  >
                    {(member.role === 'OWNER' || actorIsOwner
                      ? ORG_ROLES
                      : ORG_ROLES.filter((role) => role !== 'OWNER')
                    ).map((role) => (
                      <option key={role} value={role}>
                        {role === 'OWNER' ? 'Owner' : role === 'ADMIN' ? 'Admin' : 'Member'}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {member.projects.length === 0 ? (
                      <span className="text-xs text-muted">Sem projetos</span>
                    ) : (
                      member.projects.map((project) => (
                        <span
                          key={project.projectId}
                          className="inline-flex items-center gap-1 rounded bg-subtle px-2 py-0.5 font-mono text-xs"
                        >
                          {project.code}
                          <RoleBadge role={project.role} />
                        </span>
                      ))
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {inviteOpen ? (
        <InviteModal
          onClose={() => setInviteOpen(false)}
          onCreated={async () => {
            setInviteOpen(false);
            await load();
          }}
        />
      ) : null}
      {selected ? (
        <MemberDrawer
          member={selected}
          projects={projects}
          onClose={() => setSelectedId(null)}
          onRole={(projectId, value) => void changeProjectRole(selected, projectId, value)}
          onRemove={() => void remove(selected)}
          canRemove={selected.role !== 'OWNER' || actorIsOwner}
        />
      ) : null}
    </section>
  );
}

function InviteModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => Promise<void> }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [invitePath, setInvitePath] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const result = await api<{ inviteToken?: string }>('/members/invite', {
        method: 'POST',
        body: JSON.stringify({ email, name }),
      });
      setSent(true);
      setInvitePath(result.inviteToken ? `/invitations/${result.inviteToken}` : null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível convidar');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 px-4" data-testid="invite-modal">
      <form onSubmit={submit} className="w-[400px] max-w-full rounded-lg border border-line bg-panel p-5 text-ink">
        <h2 className="text-lg font-semibold">Convidar membro</h2>
        <p className="mt-1 text-sm text-muted">
          O convite entra como Member, sem projetos. A pessoa define a própria senha ou vincula a conta existente.
        </p>
        {error ? <p className="mt-3 text-sm text-fail">{error}</p> : null}
        {sent ? (
          <div className="mt-4">
            {invitePath ? (
              <>
                <p className="text-sm">Envie este link. Ele vale uma vez e não contém senha:</p>
                <a
                  data-testid="invite-link"
                  href={invitePath}
                  className="mt-2 block break-all font-mono text-sm text-brand"
                >
                  {invitePath}
                </a>
              </>
            ) : (
              <p data-testid="invite-sent" className="text-sm">
                Convite registrado. O link com o token não é exibido neste ambiente.
              </p>
            )}
            <button
              type="button"
              onClick={() => void onCreated()}
              className="mt-4 h-9 rounded bg-brand px-3 text-sm text-white"
            >
              Concluir
            </button>
          </div>
        ) : (
          <>
            <label className="mt-4 block text-sm" htmlFor="invite-name">
              Nome
            </label>
            <input
              id="invite-name"
              data-testid="invite-name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 h-10 w-full rounded border border-line bg-canvas px-3"
            />
            <label className="mt-3 block text-sm" htmlFor="invite-email">
              E-mail
            </label>
            <input
              id="invite-email"
              data-testid="invite-email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 h-10 w-full rounded border border-line bg-canvas px-3"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="h-9 rounded border border-line px-3 text-sm">
                Cancelar
              </button>
              <button
                type="submit"
                data-testid="invite-submit"
                disabled={pending}
                className="h-9 rounded bg-brand px-3 text-sm text-white disabled:opacity-60"
              >
                Convidar
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}

function MemberDrawer({
  member,
  projects,
  onClose,
  onRole,
  onRemove,
  canRemove,
}: {
  member: MemberItem;
  projects: ProjectItem[];
  onClose: () => void;
  onRole: (projectId: string, value: string) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const [confirm, setConfirm] = useState(false);

  return (
    <aside
      data-testid="member-drawer"
      className="fixed bottom-0 right-0 top-12 z-30 w-[420px] max-w-full overflow-y-auto border-l border-line bg-panel p-5 shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{member.name}</h2>
          <p className="text-sm text-muted">{member.email}</p>
        </div>
        <button type="button" onClick={onClose} className="text-sm text-muted">
          Fechar
        </button>
      </div>
      <div className="mt-3">
        <RoleBadge role={member.role} />
      </div>
      <h3 className="mt-6 text-sm font-medium">Projetos da organização</h3>
      <ul className="mt-3 space-y-3">
        {projects.map((project) => {
          const current = member.projects.find((item) => item.projectId === project.id)?.role ?? '';
          return (
            <li key={project.id} className="flex items-center justify-between gap-3">
              <span>
                <span className="font-mono text-xs">{project.code}</span>
                <span className="mt-0.5 block text-sm">{project.name}</span>
              </span>
              <select
                data-testid={`project-role-${project.code}`}
                aria-label={`Acesso de ${member.name} em ${project.code}`}
                value={current}
                disabled={!canRemove}
                onChange={(event) => onRole(project.id, event.target.value)}
                className="h-8 rounded border border-line bg-canvas px-2 text-sm disabled:opacity-60"
              >
                <option value="">Sem acesso</option>
                <option value={'VIEWER' satisfies ProjectRole}>Viewer</option>
                <option value={'QA' satisfies ProjectRole}>QA</option>
                <option value={'QA_LEAD' satisfies ProjectRole}>QA Lead</option>
              </select>
            </li>
          );
        })}
      </ul>
      <div className="mt-8 border-t border-line pt-4">
        {canRemove && confirm ? (
          <button
            type="button"
            data-testid="confirm-remove"
            onClick={onRemove}
            className="h-9 rounded bg-fail px-3 text-sm text-white"
          >
            Confirmar remoção
          </button>
        ) : canRemove ? (
          <button
            type="button"
            data-testid="remove-member"
            onClick={() => setConfirm(true)}
            className="h-9 rounded border border-fail px-3 text-sm text-fail"
          >
            Remover da organização
          </button>
        ) : (
          <p className="text-sm text-muted">Somente um owner pode alterar outro owner.</p>
        )}
      </div>
    </aside>
  );
}
