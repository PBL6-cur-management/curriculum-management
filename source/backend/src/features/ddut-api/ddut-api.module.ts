import { Module } from '@nestjs/common';
import { IntegrationInterceptor } from '../../shared/integration-access/integration.interceptor.js';
import { DdutApiController } from './ddut-api.controller.js';
import { DdutApiService } from './ddut-api.service.js';
import { DdutCoursesService } from './ddut-courses.service.js';

@Module({
  controllers: [DdutApiController],
  providers: [DdutApiService, DdutCoursesService, IntegrationInterceptor],
})
export class DdutApiModule {}
