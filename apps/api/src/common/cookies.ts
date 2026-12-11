import type { CookieOptions, Response } from 'express';

export const SESSION_COOKIE = 'session';
export const CSRF_COOKIE = 'csrf_token';

export type CookieEnv = {
  NODE_ENV?: string;
  COOKIE_SECURE?: string;
  SESSION_TTL_DAYS?: string;
};

/** Secure is on in production unless COOKIE_SECURE explicitly disables it. */
export function isCookieSecure(env: CookieEnv = process.env): boolean {
  if (env.COOKIE_SECURE === 'true') return true;
  if (env.COOKIE_SECURE === 'false') return false;
  return env.NODE_ENV === 'production';
}

function maxAge(env: CookieEnv): number {
  const days = Number(env.SESSION_TTL_DAYS ?? 7);
  return (Number.isFinite(days) && days > 0 ? days : 7) * 24 * 60 * 60 * 1000;
}

export function sessionCookieOptions(env: CookieEnv = process.env): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isCookieSecure(env),
    path: '/',
    maxAge: maxAge(env),
  };
}

export function csrfCookieOptions(env: CookieEnv = process.env): CookieOptions {
  return {
    httpOnly: false,
    sameSite: 'lax',
    secure: isCookieSecure(env),
    path: '/',
    maxAge: maxAge(env),
  };
}

export function attachAuthCookies(
  res: Response,
  token: string,
  csrfToken: string,
  env: CookieEnv = process.env,
): void {
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions(env));
  res.cookie(CSRF_COOKIE, csrfToken, csrfCookieOptions(env));
}

export function clearAuthCookies(res: Response, env: CookieEnv = process.env): void {
  const secure = isCookieSecure(env);
  res.clearCookie(SESSION_COOKIE, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure,
  });
  res.clearCookie(CSRF_COOKIE, {
    path: '/',
    httpOnly: false,
    sameSite: 'lax',
    secure,
  });
}
