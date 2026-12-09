import { Module } from '@nestjs/common';
import { CoursesSharedModule } from '../../shared/courses/courses-shared.module.js';
import { CourseLecturersService } from './course-lecturers.service.js';
import { CoursesController } from './courses.controller.js';
import { CoursesService } from './courses.service.js';

@Module({
  imports: [CoursesSharedModule],
  controllers: [CoursesController],
  providers: [CoursesService, CourseLecturersService],
  exports: [CourseLecturersService],
})
export class CoursesModule {}
