'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

type InvitationPreview = {
  email: string;
  name: string | null;
  role: string;
  tenantName: string;
  expiresAt: string;
};

export default function AcceptInvitationPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const { me } = useAuth();
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const signedInAsInvitee = Boolean(
    preview && me?.user.email.toLowerCase() === preview.email.toLowerCase(),
  );

  useEffect(() => {
    let cancelled = false;
    void api<InvitationPreview>(`/auth/invitations/${token}`)
      .then((data) => {
        if (!cancelled) setPreview(data);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof ApiError ? caught.message : 'Convite inválido ou expirado');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!preview) return;
    setPending(true);
    setError(null);
    try {
      await api('/auth/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({
          token,
          ...(password ? { password } : {}),
        }),
      });
      setDone(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível aceitar o convite');
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-4 text-ink">
      <section className="w-[400px] max-w-full rounded-lg border border-line bg-panel p-6 shadow-sm">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">QA Platform</p>
        <h1 className="mt-1 text-xl font-semibold">Aceitar convite</h1>
        {error ? (
          <p role="alert" data-testid="accept-error" className="mt-4 text-sm text-fail">
            {error}
          </p>
        ) : null}
        {done ? (
          <div className="mt-4" data-testid="accept-success">
            <p className="text-sm">Convite aceito. Entre com o e-mail {preview?.email}.</p>
            <a href="/login" className="mt-4 inline-flex h-10 items-center rounded bg-brand px-3 text-sm text-white">
              Ir para o login
            </a>
          </div>
        ) : preview ? (
          <form onSubmit={onSubmit}>
            <p className="mt-2 text-sm text-muted">
              {preview.tenantName} convidou {preview.email}. Informe uma senha para criar a conta ou
              confirme a senha atual se ela já existir.
            </p>
            <label className="mt-4 block text-sm font-medium" htmlFor="accept-password">
              Senha
            </label>
            <input
              id="accept-password"
              data-testid="accept-password"
              type="password"
              required={!signedInAsInvitee}
              minLength={signedInAsInvitee ? undefined : 8}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 h-10 w-full rounded border border-line bg-canvas px-3"
            />
            <button
              type="submit"
              data-testid="accept-submit"
              disabled={pending}
              className="mt-5 h-10 w-full rounded bg-brand font-medium text-white disabled:opacity-60"
            >
              {pending ? 'Aceitando…' : 'Aceitar convite'}
            </button>
            <a href="/login" className="mt-3 block text-center text-sm text-brand">
              Entrar com uma conta existente
            </a>
          </form>
        ) : !error ? (
          <p className="mt-4 text-sm text-muted">Carregando convite…</p>
        ) : null}
      </section>
    </main>
  );
}
