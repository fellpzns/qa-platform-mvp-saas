import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { SessionAuthGuard } from './session-auth.guard';
import { SessionService } from '../session.service';

function context(cookies: Record<string, string> = {}): { ctx: ExecutionContext; req: Record<string, unknown> } {
  const req: Record<string, unknown> = { cookies };
  const ctx = {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { ctx, req };
}

describe('SessionAuthGuard', () => {
  const sessions = { findValid: jest.fn() } as unknown as SessionService;
  const guard = new SessionAuthGuard(sessions);

  it('rejects a request without a session cookie', async () => {
    const { ctx } = context();
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an unknown or revoked session', async () => {
    (sessions.findValid as jest.Mock).mockResolvedValueOnce(null);
    const { ctx } = context({ session: 'raw-token' });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('attaches the user and the active tenant', async () => {
    (sessions.findValid as jest.Mock).mockResolvedValueOnce({
      id: 'session-1',
      activeTenantId: 'tenant-1',
      csrfToken: 'csrf-1',
      user: { id: 'user-1', email: 'a@b.test', name: 'Ada' },
    });
    const { ctx, req } = context({ session: 'raw-token' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user).toEqual({ id: 'user-1', email: 'a@b.test', name: 'Ada' });
    expect(req.activeTenantId).toBe('tenant-1');
    expect(req.sessionId).toBe('session-1');
  });
});
