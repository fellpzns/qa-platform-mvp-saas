import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { SESSION_COOKIE } from '../../common/cookies';
import { IS_PUBLIC_KEY } from '../decorators';
import { SessionService } from '../session.service';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const raw = request.cookies?.[SESSION_COOKIE];
    if (!raw || typeof raw !== 'string') {
      throw new UnauthorizedException('Sessão ausente');
    }
    const session = await this.sessions.findValid(raw);
    if (!session) {
      throw new UnauthorizedException('Sessão inválida');
    }
    request.user = {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
    };
    request.sessionId = session.id;
    request.activeTenantId = session.activeTenantId;
    request.csrfToken = session.csrfToken;
    return true;
  }
}
