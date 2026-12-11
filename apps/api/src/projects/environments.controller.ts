import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { RequireProjectRole, RequireTenantRole } from '../auth/decorators';
import { ProjectMembershipGuard } from '../auth/guards/project-membership.guard';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard';
import { TenantMembershipGuard } from '../auth/guards/tenant-membership.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EnvironmentsService } from './environments.service';
import {
  createEnvironmentSchema,
  updateEnvironmentSchema,
  type CreateEnvironmentInput,
  type UpdateEnvironmentInput,
} from './schemas';

@ApiTags('environments')
@ApiCookieAuth('session')
@Controller('projects/:projectId/environments')
@UseGuards(SessionAuthGuard, TenantMembershipGuard, ProjectMembershipGuard)
export class EnvironmentsController {
  constructor(private readonly environments: EnvironmentsService) {}

  @Get()
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('VIEWER')
  @ApiOperation({ summary: 'Lista os ambientes do projeto' })
  list(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.environments
      .list(req.activeTenantId!, projectId)
      .then((environments) => ({ environments }));
  }

  @Post()
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('QA_LEAD')
  @ApiOperation({ summary: 'Cria um ambiente (QA Lead, Admin ou Owner)' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['name', 'slug'],
      properties: {
        name: { type: 'string' },
        slug: { type: 'string', example: 'preview-qa2' },
        baseUrl: { type: 'string', nullable: true },
        isDefault: { type: 'boolean' },
      },
    },
  })
  create(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(createEnvironmentSchema)) body: CreateEnvironmentInput,
  ) {
    return this.environments.create(req.activeTenantId!, req.user!.id, projectId, body);
  }

  @Patch(':environmentId')
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('QA_LEAD')
  @ApiOperation({ summary: 'Atualiza um ambiente. O slug é imutável.' })
  update(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('environmentId') environmentId: string,
    @Body(new ZodValidationPipe(updateEnvironmentSchema)) body: UpdateEnvironmentInput,
  ) {
    return this.environments.update(
      req.activeTenantId!,
      req.user!.id,
      projectId,
      environmentId,
      body,
    );
  }

  @Delete(':environmentId')
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('QA_LEAD')
  @ApiOperation({ summary: 'Remove um ambiente' })
  remove(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('environmentId') environmentId: string,
  ) {
    return this.environments.remove(req.activeTenantId!, req.user!.id, projectId, environmentId);
  }
}
