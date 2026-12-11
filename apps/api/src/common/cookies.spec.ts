import { csrfCookieOptions, isCookieSecure, sessionCookieOptions } from './cookies';

describe('cookie flags', () => {
  it('enables Secure in production', () => {
    expect(isCookieSecure({ NODE_ENV: 'production' })).toBe(true);
    expect(sessionCookieOptions({ NODE_ENV: 'production' }).secure).toBe(true);
    expect(csrfCookieOptions({ NODE_ENV: 'production' }).secure).toBe(true);
  });

  it('lets COOKIE_SECURE override production and local defaults', () => {
    expect(isCookieSecure({ NODE_ENV: 'production', COOKIE_SECURE: 'false' })).toBe(false);
    expect(isCookieSecure({ NODE_ENV: 'test', COOKIE_SECURE: 'true' })).toBe(true);
    expect(isCookieSecure({ NODE_ENV: 'development' })).toBe(false);
  });

  it('keeps the session cookie HttpOnly and the csrf cookie readable', () => {
    const session = sessionCookieOptions({ NODE_ENV: 'test', COOKIE_SECURE: 'false' });
    const csrf = csrfCookieOptions({ NODE_ENV: 'test', COOKIE_SECURE: 'false' });
    expect(session.httpOnly).toBe(true);
    expect(session.sameSite).toBe('lax');
    expect(session.secure).toBe(false);
    expect(csrf.httpOnly).toBe(false);
    expect(csrf.sameSite).toBe('lax');
  });
});
