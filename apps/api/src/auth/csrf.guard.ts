import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { CSRF_COOKIE, SESSION_COOKIE } from '../common/cookies';
import { validateCsrf } from './csrf';
import { SessionService } from './session.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;

    const raw = request.cookies?.[SESSION_COOKIE];
    if (!raw || typeof raw !== 'string') return true;

    const session = await this.sessions.findValid(raw);
    if (!session) return true;

    const header = request.header('x-csrf-token') ?? undefined;
    const cookie = request.cookies?.[CSRF_COOKIE];
    const ok = validateCsrf({
      header,
      cookie: typeof cookie === 'string' ? cookie : undefined,
      expected: session.csrfToken,
    });
    if (!ok) throw new ForbiddenException('CSRF token inválido');
    return true;
  }
}
