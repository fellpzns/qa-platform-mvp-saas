import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EnvironmentsController } from './environments.controller';
import { EnvironmentsService } from './environments.service';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { SprintsController } from './sprints.controller';
import { SprintsService } from './sprints.service';
import { SuitesController } from './suites.controller';
import { SuitesService } from './suites.service';

@Module({
  imports: [AuthModule],
  controllers: [ProjectsController, EnvironmentsController, SprintsController, SuitesController],
  providers: [ProjectsService, EnvironmentsService, SprintsService, SuitesService],
})
export class ProjectsModule {}
