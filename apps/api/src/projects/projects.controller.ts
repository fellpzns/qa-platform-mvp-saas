import { Body, Controller, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RequireProjectRole, RequireTenantRole } from '../auth/decorators';
import { ProjectMembershipGuard } from '../auth/guards/project-membership.guard';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard';
import { TenantMembershipGuard } from '../auth/guards/tenant-membership.guard';
import { ProjectsService } from './projects.service';
import { updateProjectSchema, type UpdateProjectInput } from './schemas';

@ApiTags('projects')
@ApiCookieAuth('session')
@Controller('projects')
@UseGuards(SessionAuthGuard, TenantMembershipGuard, ProjectMembershipGuard)
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  @RequireTenantRole('MEMBER')
  @ApiOperation({ summary: 'Lista os projetos visíveis na organização ativa' })
  list(@Req() req: Request) {
    return this.projects.list(req.activeTenantId!, req.user!.id).then((projects) => ({ projects }));
  }

  @Get(':projectId')
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('VIEWER')
  @ApiOperation({ summary: 'Detalhe de um projeto visível para o usuário' })
  get(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.projects.get(req.activeTenantId!, req.user!.id, projectId);
  }

  @Patch(':projectId')
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('QA_LEAD')
  @ApiOperation({ summary: 'Atualiza um projeto (QA Lead, Admin ou Owner)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
      },
    },
  })
  update(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(updateProjectSchema)) body: UpdateProjectInput,
  ) {
    return this.projects.update(req.activeTenantId!, projectId, body);
  }
}
