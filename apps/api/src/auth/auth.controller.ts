import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { attachAuthCookies, clearAuthCookies, csrfCookieOptions } from '../common/cookies';
import { AuthService } from './auth.service';
import { LoginRateLimiter } from './login-rate-limiter';
import { Public } from './decorators';
import { SessionAuthGuard } from './guards/session-auth.guard';
import { loginSchema, ssoStatusSchema, switchTenantSchema } from './schemas';
import type { LoginInput, SwitchTenantInput } from './schemas';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly limiter: LoginRateLimiter,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Autentica com e-mail e senha e abre uma sessão' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['email', 'password'],
      properties: {
        email: { type: 'string', format: 'email' },
        password: { type: 'string' },
      },
    },
  })
  @ApiOkResponse({ description: 'Sessão criada. Cookies session e csrf_token definidos.' })
  @ApiUnauthorizedResponse({ description: 'E-mail ou senha inválidos' })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const limit = this.limiter.consume(key);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfter));
      throw new HttpException(
        {
          statusCode: 429,
          message: 'Muitas tentativas de login. Tente novamente em instantes.',
          retryAfter: limit.retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const result = await this.auth.login(body.email, body.password);
    attachAuthCookies(res, result.token, result.csrfToken);
    const { token: _token, ...profile } = result;
    return profile;
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth('session')
  @ApiOperation({ summary: 'Revoga a sessão atual e limpa os cookies' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.sessionId!);
    clearAuthCookies(res);
    return { ok: true };
  }

  @Get('me')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth('session')
  @ApiOperation({
    summary: 'Usuário atual, organização ativa e organizações acessíveis',
  })
  async me(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const profile = await this.auth.profile(req.user!.id, req.activeTenantId ?? null, req.csrfToken!);
    res.cookie('csrf_token', profile.csrfToken, csrfCookieOptions());
    return profile;
  }

  @Post('switch-tenant')
  @HttpCode(200)
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth('session')
  @ApiOperation({ summary: 'Troca a organização ativa e rotaciona a sessão' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['tenantId'],
      properties: { tenantId: { type: 'string', format: 'uuid' } },
    },
  })
  async switchTenant(
    @Body(new ZodValidationPipe(switchTenantSchema)) body: SwitchTenantInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.switchTenant(req.user!.id, req.sessionId!, body.tenantId);
    attachAuthCookies(res, result.token, result.csrfToken);
    const { token: _token, ...profile } = result;
    return profile;
  }

  @Get('csrf')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth('session')
  @ApiOperation({ summary: 'Devolve o token CSRF da sessão atual' })
  csrf(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.cookie('csrf_token', req.csrfToken, csrfCookieOptions());
    return { csrfToken: req.csrfToken };
  }

  @Public()
  @Get('sso/status')
  @ApiOperation({ summary: 'Consulta se um domínio tem SSO configurado (stub)' })
  @ApiQuery({ name: 'domain', required: true, example: 'acme.test' })
  ssoStatus(@Query(new ZodValidationPipe(ssoStatusSchema)) query: { domain: string }) {
    return this.auth.ssoStatus(query.domain);
  }
}
