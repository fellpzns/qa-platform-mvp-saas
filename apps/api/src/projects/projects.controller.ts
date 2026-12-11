import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { createProjectSchema, type CreateProjectInput } from '@qa/shared';
import type { Request } from 'express';
import { RequireProjectRole, RequireTenantRole } from '../auth/decorators';
import { ProjectMembershipGuard } from '../auth/guards/project-membership.guard';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard';
import { TenantMembershipGuard } from '../auth/guards/tenant-membership.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ProjectsService } from './projects.service';
import {
  listProjectsQuerySchema,
  updateProjectSchema,
  type ListProjectsQuery,
  type UpdateProjectInput,
} from './schemas';

@ApiTags('projects')
@ApiCookieAuth('session')
@Controller('projects')
@UseGuards(SessionAuthGuard, TenantMembershipGuard, ProjectMembershipGuard)
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  @RequireTenantRole('MEMBER')
  @ApiOperation({ summary: 'Lista projetos ativos visíveis para o papel do usuário' })
  @ApiQuery({ name: 'includeArchived', required: false, enum: ['true', 'false'] })
  list(
    @Req() req: Request,
    @Query(new ZodValidationPipe(listProjectsQuerySchema)) query: ListProjectsQuery,
  ) {
    return this.projects
      .list(req.activeTenantId!, req.user!.id, query.includeArchived === 'true')
      .then((projects) => ({ projects }));
  }

  @Post()
  @RequireTenantRole('ADMIN')
  @ApiOperation({ summary: 'Cria um projeto (Owner ou Admin)' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['code', 'name'],
      properties: {
        code: { type: 'string', example: 'FSBC', minLength: 2, maxLength: 10 },
        name: { type: 'string' },
        description: { type: 'string' },
      },
    },
  })
  create(
    @Req() req: Request,
    @Body(new ZodValidationPipe(createProjectSchema)) body: CreateProjectInput,
  ) {
    return this.projects.create(req.activeTenantId!, req.user!.id, body);
  }

  @Get('code/:code')
  @RequireTenantRole('MEMBER')
  @ApiOperation({ summary: 'Busca um projeto pelo código, respeitando o vínculo' })
  getByCode(@Req() req: Request, @Param('code') code: string) {
    return this.projects.getByCode(req.activeTenantId!, req.user!.id, code);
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
        description: { type: 'string', nullable: true },
      },
    },
  })
  update(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(updateProjectSchema)) body: UpdateProjectInput,
  ) {
    return this.projects.update(req.activeTenantId!, req.user!.id, projectId, body);
  }

  @Post(':projectId/archive')
  @HttpCode(200)
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('VIEWER')
  @ApiOperation({ summary: 'Arquiva logicamente um projeto (Owner ou Admin)' })
  archive(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.projects.archive(req.activeTenantId!, req.user!.id, projectId, req.tenantRole!);
  }

  @Post(':projectId/unarchive')
  @HttpCode(200)
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('VIEWER')
  @ApiOperation({ summary: 'Restaura um projeto arquivado (Owner ou Admin)' })
  unarchive(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.projects.unarchive(req.activeTenantId!, req.user!.id, projectId, req.tenantRole!);
  }
}
