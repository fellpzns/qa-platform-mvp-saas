'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { AuthProfile } from '@/lib/types';

export default function LoginPage() {
  const router = useRouter();
  const { me, loading, setMe } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryAfter, setRetryAfter] = useState<number | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!loading && me) router.replace('/orgs');
  }, [loading, me, router]);

  useEffect(() => {
    if (retryAfter === null || retryAfter <= 0) return;
    const timer = window.setInterval(() => {
      setRetryAfter((current) => (current === null || current <= 1 ? null : current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAfter]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const profile = await api<AuthProfile>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setMe(profile);
      router.push('/orgs');
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 429) {
        setRetryAfter(caught.retryAfter ?? 30);
        setError(null);
      } else {
        setError('E-mail ou senha inválidos');
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-4">
      <form
        onSubmit={onSubmit}
        className="w-[400px] max-w-full rounded-lg border border-line bg-panel p-6 shadow-sm"
      >
        <p className="text-xs font-medium uppercase tracking-wide text-muted">QA Platform</p>
        <h1 className="mt-1 text-xl font-semibold">Entrar</h1>
        <p className="mt-1 text-sm text-muted">Use o e-mail da sua organização.</p>

        {error ? (
          <p role="alert" data-testid="login-error" className="mt-4 rounded border border-fail/30 bg-fail/10 px-3 py-2 text-sm text-fail">
            {error}
          </p>
        ) : null}
        {retryAfter ? (
          <p role="alert" data-testid="login-rate-limit" className="mt-4 rounded border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
            Muitas tentativas. Tente novamente em {retryAfter}s.
          </p>
        ) : null}

        <label className="mt-5 block text-sm font-medium" htmlFor="email">
          E-mail
        </label>
        <input
          id="email"
          data-testid="login-email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="mt-1 h-10 w-full rounded border border-line bg-canvas px-3"
        />

        <label className="mt-4 block text-sm font-medium" htmlFor="password">
          Senha
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="password"
            data-testid="login-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-10 w-full rounded border border-line bg-canvas px-3"
          />
          <button
            type="button"
            data-testid="toggle-password"
            onClick={() => setShowPassword((value) => !value)}
            className="h-10 shrink-0 rounded border border-line px-3 text-xs text-muted"
          >
            {showPassword ? 'Ocultar' : 'Mostrar'}
          </button>
        </div>

        <button
          type="submit"
          data-testid="login-submit"
          disabled={pending || retryAfter !== null}
          className="mt-5 h-10 w-full rounded bg-brand font-medium text-white disabled:opacity-60"
        >
          {pending ? 'Entrando…' : 'Entrar'}
        </button>
        <button
          type="button"
          data-testid="sso-button"
          disabled
          className="mt-2 h-10 w-full rounded border border-line text-sm text-muted"
        >
          Entrar com SSO corporativo (Em breve)
        </button>
      </form>
    </main>
  );
}
