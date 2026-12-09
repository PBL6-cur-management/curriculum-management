import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { CurrentAccess } from '../../shared/authz/current-access.decorator.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { RequirePermission } from '../../shared/authz/require-permission.decorator.js';
import { AnyAuthenticated } from '../../shared/authz/any-authenticated.decorator.js';
import { COURSE_TRANSITION } from './course-status.js';
import { CourseHistoryDto } from './course-history.dto.js';
import {
  AddCourseLecturerDto,
  CourseLecturerCandidateDto,
  CourseLecturerDto,
  UpdateCourseLecturerDto,
} from './course-lecturers.dto.js';
import { CourseLecturersService } from './course-lecturers.service.js';
import { CourseQueryDto } from './course-query.dto.js';
import { CourseDetailDto, CoursePageDto } from './course.dto.js';
import { CoursesService } from './courses.service.js';
import { CreateCourseDto } from './create-course.dto.js';
import { DiscontinueCourseDto } from './discontinue-course.dto.js';
import { UpdateCourseDto } from './update-course.dto.js';

@ApiTags('courses')
@ApiCookieAuth()
@Controller('courses')
export class CoursesController {
  constructor(
    private readonly courses: CoursesService,
    private readonly courseLecturers: CourseLecturersService,
  ) {}

  @Get()
  @RequirePermission(PERMISSIONS.COURSE_VIEW)
  @ApiOkResponse({ type: CoursePageDto })
  list(@Query() query: CourseQueryDto, @CurrentAccess() access: AccessContext) {
    return this.courses.list(query, access);
  }

  @Post()
  @RequirePermission(PERMISSIONS.COURSE_EDIT)
  @ApiCreatedResponse({ type: CourseDetailDto })
  create(@Body() dto: CreateCourseDto, @CurrentAccess() access: AccessContext) {
    return this.courses.create(dto, access);
  }

  @Get(':courseId')
  @RequirePermission(PERMISSIONS.COURSE_VIEW)
  @ApiOkResponse({ type: CourseDetailDto })
  detail(
    @Param('courseId') courseId: string,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.courses.detail(courseId, access);
  }

  @Patch(':courseId')
  @RequirePermission(PERMISSIONS.COURSE_EDIT)
  @ApiOkResponse({ type: CourseDetailDto })
  update(
    @Param('courseId') courseId: string,
    @Body() dto: UpdateCourseDto,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.courses.update(courseId, dto, access);
  }

  @Post(':courseId/discontinue')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSIONS.COURSE_EDIT)
  @ApiOkResponse({ type: CourseDetailDto })
  discontinue(
    @Param('courseId') courseId: string,
    @CurrentAccess() access: AccessContext,
    @Body() dto?: DiscontinueCourseDto,
  ) {
    return this.courses.transition(
      courseId,
      COURSE_TRANSITION.DISCONTINUE,
      access,
      { replacementCourseId: dto?.replacementCourseId },
    );
  }

  @Post(':courseId/reopen')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSIONS.COURSE_EDIT)
  @ApiOkResponse({ type: CourseDetailDto })
  reopen(
    @Param('courseId') courseId: string,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.courses.transition(courseId, COURSE_TRANSITION.REOPEN, access);
  }

  @Post(':courseId/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSIONS.COURSE_EDIT)
  @ApiOkResponse({ type: CourseDetailDto })
  cancel(
    @Param('courseId') courseId: string,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.courses.transition(courseId, COURSE_TRANSITION.CANCEL, access);
  }

  @Get(':courseId/history')
  @RequirePermission(PERMISSIONS.COURSE_VIEW)
  @ApiOkResponse({ type: CourseHistoryDto })
  history(
    @Param('courseId') courseId: string,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.courses.history(courseId, access);
  }

  @Get(':courseId/lecturer-candidates')
  @AnyAuthenticated()
  @ApiOkResponse({ type: [CourseLecturerCandidateDto] })
  lecturerCandidates(
    @Param('courseId') courseId: string,
    @Query('q') q: string | undefined,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.courseLecturers.searchCandidates(courseId, q, access);
  }

  @Get(':courseId/lecturers')
  @RequirePermission(PERMISSIONS.COURSE_VIEW)
  @ApiOkResponse({ type: [CourseLecturerDto] })
  listLecturers(
    @Param('courseId') courseId: string,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.courseLecturers.list(courseId, access);
  }

  @Post(':courseId/lecturers')
  @AnyAuthenticated()
  @ApiCreatedResponse({ type: [CourseLecturerDto] })
  addLecturer(
    @Param('courseId') courseId: string,
    @Body() dto: AddCourseLecturerDto,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.courseLecturers.add(courseId, dto, access);
  }

  @Patch(':courseId/lecturers/:lecturerId')
  @AnyAuthenticated()
  @ApiOkResponse({ type: [CourseLecturerDto] })
  updateLecturer(
    @Param('courseId') courseId: string,
    @Param('lecturerId') lecturerId: string,
    @Body() dto: UpdateCourseLecturerDto,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.courseLecturers.update(courseId, lecturerId, dto, access);
  }

  @Delete(':courseId/lecturers/:lecturerId')
  @AnyAuthenticated()
  @ApiOkResponse({ type: [CourseLecturerDto] })
  removeLecturer(
    @Param('courseId') courseId: string,
    @Param('lecturerId') lecturerId: string,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.courseLecturers.remove(courseId, lecturerId, access);
  }
}
