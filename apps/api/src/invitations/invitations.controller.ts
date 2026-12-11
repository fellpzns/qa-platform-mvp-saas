import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '../auth/decorators';
import { SessionService } from '../auth/session.service';
import { SESSION_COOKIE } from '../common/cookies';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { InvitationRateLimiter } from './invitation-rate-limiter';
import { InvitationsService } from './invitations.service';
import { acceptInvitationSchema, type AcceptInvitationInput } from './schemas';

@ApiTags('auth')
@Public()
@Controller('auth/invitations')
export class InvitationsController {
  constructor(
    private readonly invitations: InvitationsService,
    private readonly sessions: SessionService,
    private readonly limiter: InvitationRateLimiter,
  ) {}

  @Get(':token')
  @ApiOperation({ summary: 'Mostra um convite pendente sem revelar se a conta já existe' })
  preview(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Param('token') token: string) {
    this.enforceLimit(req, res);
    return this.invitations.preview(token);
  }

  @Post('accept')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Aceita um convite. Conta nova define senha; conta existente exige senha atual ou sessão dela',
  })
  async accept(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(acceptInvitationSchema)) body: AcceptInvitationInput,
  ) {
    this.enforceLimit(req, res);
    return this.invitations.accept({ ...body, actorEmail: await this.actorEmail(req) });
  }

  private enforceLimit(req: Request, res: Response): void {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const limit = this.limiter.consume(`invite:${key}`);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfter));
      throw new HttpException(
        {
          statusCode: 429,
          message: 'Muitas tentativas. Tente novamente em instantes.',
          retryAfter: limit.retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async actorEmail(req: Request): Promise<string | null> {
    const raw = req.cookies?.[SESSION_COOKIE];
    if (!raw || typeof raw !== 'string') return null;
    const session = await this.sessions.findValid(raw);
    return session?.user.email ?? null;
  }
}
