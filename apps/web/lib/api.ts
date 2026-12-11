let csrfToken: string | null = null;

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  const value = match?.[1];
  return value ? decodeURIComponent(value) : null;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfter: number | null = null,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const token = csrfToken ?? readCookie('csrf_token');
    if (token) headers.set('X-CSRF-Token', token);
  }

  const response = await fetch(`/api${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });
  const text = await response.text();
  const data = text
    ? (JSON.parse(text) as T & { csrfToken?: string; message?: string; retryAfter?: number })
    : ({} as T);
  if (
    data &&
    typeof data === 'object' &&
    'csrfToken' in data &&
    typeof data.csrfToken === 'string'
  ) {
    csrfToken = data.csrfToken;
  }
  if (!response.ok) {
    const retryHeader = response.headers.get('retry-after');
    const retryAfter = retryHeader
      ? Number(retryHeader)
      : ((data as { retryAfter?: number }).retryAfter ?? null);
    const rawMessage = (data as { message?: unknown }).message;
    const message = Array.isArray(rawMessage)
      ? rawMessage.map(String).join('; ')
      : typeof rawMessage === 'string' && rawMessage
        ? rawMessage
        : 'Não foi possível concluir a operação';
    throw new ApiError(message, response.status, retryAfter);
  }
  return data;
}

export function clearCsrf(): void {
  csrfToken = null;
}
