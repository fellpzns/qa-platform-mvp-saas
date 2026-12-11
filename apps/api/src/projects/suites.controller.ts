import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { RequireProjectRole, RequireTenantRole } from '../auth/decorators';
import { ProjectMembershipGuard } from '../auth/guards/project-membership.guard';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard';
import { TenantMembershipGuard } from '../auth/guards/tenant-membership.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  createSuiteSchema,
  updateSuiteSchema,
  type CreateSuiteInput,
  type UpdateSuiteInput,
} from './schemas';
import { SuitesService } from './suites.service';

@ApiTags('suites')
@ApiCookieAuth('session')
@Controller('projects/:projectId/suites')
@UseGuards(SessionAuthGuard, TenantMembershipGuard, ProjectMembershipGuard)
export class SuitesController {
  constructor(private readonly suites: SuitesService) {}

  @Get()
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('VIEWER')
  @ApiOperation({ summary: 'Lista a árvore de suítes do projeto, com a contagem de casos' })
  list(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.suites.list(req.activeTenantId!, projectId).then((suites) => ({ suites }));
  }

  @Post()
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('QA')
  @ApiOperation({ summary: 'Cria uma suíte raiz ou aninhada (QA ou superior)' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
        parentId: { type: 'string', format: 'uuid', nullable: true },
      },
    },
  })
  create(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(createSuiteSchema)) body: CreateSuiteInput,
  ) {
    return this.suites.create(req.activeTenantId!, req.user!.id, projectId, body);
  }

  @Patch(':suiteId')
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('QA')
  @ApiOperation({ summary: 'Renomeia, reordena ou move uma suíte. Ciclos são rejeitados.' })
  update(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('suiteId') suiteId: string,
    @Body(new ZodValidationPipe(updateSuiteSchema)) body: UpdateSuiteInput,
  ) {
    return this.suites.update(req.activeTenantId!, req.user!.id, projectId, suiteId, body);
  }

  @Delete(':suiteId')
  @RequireTenantRole('MEMBER')
  @RequireProjectRole('QA')
  @ApiOperation({ summary: 'Exclui a suíte e promove as sub-suítes para o pai' })
  remove(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('suiteId') suiteId: string,
  ) {
    return this.suites.remove(req.activeTenantId!, req.user!.id, projectId, suiteId);
  }
}
