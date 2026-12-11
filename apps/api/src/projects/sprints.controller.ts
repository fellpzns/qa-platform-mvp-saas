import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { RequireProjectRole, RequireTenantRole } from '../auth/decorators';
import { ProjectMembershipGuard } from '../auth/guards/project-membership.guard';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard';
import { TenantMembershipGuard } from '../auth/guards/tenant-membership.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  createSprintSchema,
  updateSprintSchema,
  type CreateSprintInput,
  type UpdateSprintInput,
} from './schemas';
import { SprintsService } from './sprints.service';

@ApiTags('sprints')
@ApiCookieAuth('session')
@Controller('projects/:projectId/sprints')
@UseGuards(SessionAuthGuard, TenantMembershipGuard, ProjectMembershipGuard)
export class SprintsController {
  constructor(private readonly sprints: SprintsService) {}

  @Get()
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('VIEWER')
  @ApiOperation({ summary: 'Lista sprints, com a sprint ativa no topo' })
  list(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.sprints.list(req.activeTenantId!, projectId).then((sprints) => ({ sprints }));
  }

  @Post()
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('QA_LEAD')
  @ApiOperation({ summary: 'Cria uma sprint (QA Lead, Admin ou Owner)' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['name', 'startDate', 'endDate'],
      properties: {
        name: { type: 'string' },
        goal: { type: 'string' },
        startDate: { type: 'string', example: '2026-12-01' },
        endDate: { type: 'string', example: '2026-12-14' },
        status: { type: 'string', enum: ['PLANNED', 'ACTIVE', 'CLOSED'] },
        externalId: { type: 'string', description: 'Chave ou id da sprint no Jira' },
      },
    },
  })
  create(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(createSprintSchema)) body: CreateSprintInput,
  ) {
    return this.sprints.create(req.activeTenantId!, req.user!.id, projectId, body);
  }

  @Patch(':sprintId')
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('QA_LEAD')
  @ApiOperation({ summary: 'Atualiza uma sprint' })
  update(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
    @Body(new ZodValidationPipe(updateSprintSchema)) body: UpdateSprintInput,
  ) {
    return this.sprints.update(req.activeTenantId!, req.user!.id, projectId, sprintId, body);
  }

  @Delete(':sprintId')
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('QA_LEAD')
  @ApiOperation({ summary: 'Remove uma sprint' })
  remove(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
  ) {
    return this.sprints.remove(req.activeTenantId!, req.user!.id, projectId, sprintId);
  }
}
