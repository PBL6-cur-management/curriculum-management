import { Module } from '@nestjs/common';
import { FilesModule } from '../../shared/files/files.module.js';
import { IntegrationInterceptor } from '../../shared/integration-access/integration.interceptor.js';
import { DdutApiController } from './ddut-api.controller.js';
import { DdutApiService } from './ddut-api.service.js';
import { DdutCoursesService } from './ddut-courses.service.js';

@Module({
  imports: [FilesModule],
  controllers: [DdutApiController],
  providers: [DdutApiService, DdutCoursesService, IntegrationInterceptor],
})
export class DdutApiModule {}
