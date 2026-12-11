import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { InvitationsService } from './invitations.service';
import { acceptInvitationSchema, type AcceptInvitationInput } from './schemas';

@ApiTags('auth')
@Public()
@Controller('auth/invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get(':token')
  @ApiOperation({ summary: 'Mostra um convite pendente sem revelar se a conta já existe no login' })
  preview(@Param('token') token: string) {
    return this.invitations.preview(token);
  }

  @Post('accept')
  @HttpCode(200)
  @ApiOperation({ summary: 'Aceita um convite, define a senha de uma conta nova ou vincula a conta existente' })
  accept(@Body(new ZodValidationPipe(acceptInvitationSchema)) body: AcceptInvitationInput) {
    return this.invitations.accept(body);
  }
}
