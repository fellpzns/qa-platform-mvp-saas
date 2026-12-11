import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { TenantRole } from '@prisma/client';
import type { Request } from 'express';
import { RequireProjectRole, RequireTenantRole } from '../auth/decorators';
import { ProjectMembershipGuard } from '../auth/guards/project-membership.guard';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard';
import { TenantMembershipGuard } from '../auth/guards/tenant-membership.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { MembersService } from './members.service';
import {
  assignProjectRoleSchema,
  inviteMemberSchema,
  updateMemberRoleSchema,
  type AssignProjectRoleInput,
  type InviteMemberInput,
  type UpdateMemberRoleInput,
} from './schemas';

@ApiTags('members')
@ApiCookieAuth('session')
@Controller('members')
@UseGuards(SessionAuthGuard, TenantMembershipGuard, ProjectMembershipGuard)
@RequireTenantRole('ADMIN')
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get()
  @ApiOperation({ summary: 'Lista membros da organização ativa com papéis de projeto' })
  async list(@Req() req: Request) {
    const members = await this.members.list(req.activeTenantId!);
    return { members };
  }

  @Post('invite')
  @ApiOperation({ summary: 'Cria um convite por token, sem senha temporária' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['email'],
      properties: {
        email: { type: 'string', format: 'email' },
        name: { type: 'string' },
        role: { type: 'string', enum: ['OWNER', 'ADMIN', 'MEMBER'] },
      },
    },
  })
  invite(
    @Req() req: Request,
    @Body(new ZodValidationPipe(inviteMemberSchema)) body: InviteMemberInput,
  ) {
    return this.members.invite(req.activeTenantId!, req.user!.id, this.actorRole(req), body);
  }

  @Patch(':userId/role')
  @ApiOperation({ summary: 'Altera o papel do membro na organização' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['role'],
      properties: { role: { type: 'string', enum: ['OWNER', 'ADMIN', 'MEMBER'] } },
    },
  })
  updateRole(
    @Req() req: Request,
    @Param('userId') userId: string,
    @Body(new ZodValidationPipe(updateMemberRoleSchema)) body: UpdateMemberRoleInput,
  ) {
    return this.members.updateRole(
      req.activeTenantId!,
      req.user!.id,
      this.actorRole(req),
      userId,
      body.role,
    );
  }

  @Put(':userId/projects/:projectId')
  @RequireProjectRole('VIEWER')
  @ApiOperation({ summary: 'Concede ou atualiza o papel do membro em um projeto' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['role'],
      properties: { role: { type: 'string', enum: ['QA_LEAD', 'QA', 'VIEWER'] } },
    },
  })
  assignProject(
    @Req() req: Request,
    @Param('userId') userId: string,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(assignProjectRoleSchema)) body: AssignProjectRoleInput,
  ) {
    return this.members.assignProject(
      req.activeTenantId!,
      req.user!.id,
      this.actorRole(req),
      userId,
      projectId,
      body.role,
    );
  }

  @Delete(':userId/projects/:projectId')
  @RequireProjectRole('VIEWER')
  @ApiOperation({ summary: 'Revoga o acesso do membro a um projeto' })
  revokeProject(
    @Req() req: Request,
    @Param('userId') userId: string,
    @Param('projectId') projectId: string,
  ) {
    return this.members.revokeProject(
      req.activeTenantId!,
      req.user!.id,
      this.actorRole(req),
      userId,
      projectId,
    );
  }

  @Delete(':userId')
  @ApiOperation({ summary: 'Remove o membro da organização e seus acessos de projeto' })
  remove(@Req() req: Request, @Param('userId') userId: string) {
    return this.members.remove(req.activeTenantId!, req.user!.id, this.actorRole(req), userId);
  }

  private actorRole(req: Request): TenantRole {
    if (!req.tenantRole) throw new ForbiddenException('Permissão insuficiente');
    return req.tenantRole;
  }
}
