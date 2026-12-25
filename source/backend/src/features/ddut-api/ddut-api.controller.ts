import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../../shared/auth/public.decorator.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { ATTACHMENT_MIMES } from '../../shared/files/attachment-types.js';
import { sendFile } from '../../shared/files/send-file.js';
import { INTEGRATION_ERRORS } from '../../shared/integration-access/integration.errors.js';
import {
  IntegrationInterceptor,
  IntegrationResourceOf,
} from '../../shared/integration-access/integration.interceptor.js';
import { STORED_VERSION_NUMBER_PATTERN } from '../../shared/releases/version-number.js';
import { DdutApiService } from './ddut-api.service.js';
import {
  DdutCohortListDto,
  DdutCourseCatalogPageDto,
  DdutCourseCatalogQueryDto,
  DdutCourseDetailDto,
  DdutProgramCatalogPageDto,
  DdutProgramCatalogQueryDto,
  DdutProgramVersionDto,
  DdutSemesterListDto,
  DdutSyllabusDto,
  DdutSyllabusQueryDto,
} from './dto/ddut-api.dto.js';

export const DDUT_API_KEY_SCHEME = 'api-key';

// Read-only for dDUT & partner systems. Keyed strictly by natural codes (no internal CUIDs/UUIDs).
@ApiTags('dDUT v1')
@ApiSecurity(DDUT_API_KEY_SCHEME)
@Public()
@UseInterceptors(IntegrationInterceptor)
@Controller('v1')
export class DdutApiController {
  constructor(private readonly api: DdutApiService) {}

  @Get('hoc-ky')
  @IntegrationResourceOf('PROGRAM_VERSION')
  @ApiOperation({
    operationId: 'ddutV1ListSemesters',
    summary: 'Danh sách học kỳ theo mã tự nhiên',
  })
  @ApiOkResponse({ type: DdutSemesterListDto })
  semesters() {
    return this.api.listSemesters();
  }

  @Get('khoa')
  @IntegrationResourceOf('PROGRAM_VERSION')
  @ApiOperation({
    operationId: 'ddutV1ListCohorts',
    summary: 'Danh sách khóa tuyển sinh theo mã tự nhiên',
  })
  @ApiOkResponse({ type: DdutCohortListDto })
  cohorts() {
    return this.api.listCohorts();
  }

  @Get('chuong-trinh')
  @IntegrationResourceOf('PROGRAM_VERSION')
  @ApiOperation({
    operationId: 'ddutV1ListPrograms',
    summary:
      'Danh mục chương trình đào tạo đã ban hành, hỗ trợ lọc theo khóa tuyển sinh và học kỳ hiệu lực',
  })
  @ApiOkResponse({ type: DdutProgramCatalogPageDto })
  programCatalog(@Query() query: DdutProgramCatalogQueryDto) {
    return this.api.programCatalog(query);
  }

  @Get('hoc-phan')
  @IntegrationResourceOf('COURSE_CATALOG')
  @ApiOperation({
    operationId: 'ddutV1ListCourses',
    summary: 'Danh mục học phần phân trang và lọc theo mã tự nhiên',
  })
  @ApiOkResponse({ type: DdutCourseCatalogPageDto })
  courseCatalog(@Query() query: DdutCourseCatalogQueryDto) {
    return this.api.courseCatalog(query);
  }

  @Get('hoc-phan/:maHP')
  @IntegrationResourceOf('COURSE_DETAIL')
  @ApiOperation({
    operationId: 'ddutV1GetCourseDetail',
    summary:
      'Chi tiết học phần, đề cương đã công bố mới nhất, công thức điểm và quan hệ học phần theo mã học phần',
  })
  @ApiOkResponse({ type: DdutCourseDetailDto })
  courseDetail(@Param('maHP') maHP: string) {
    return this.api.courseDetail(maHP);
  }

  @Get('chuong-trinh/:maCT/phien-ban/:soPB')
  @IntegrationResourceOf('PROGRAM_VERSION')
  @ApiOperation({
    operationId: 'ddutV1GetProgramVersion',
    summary: 'Nội dung một phiên bản chương trình đã ban hành',
  })
  @ApiOkResponse({ type: DdutProgramVersionDto })
  programVersion(@Param('maCT') maCT: string, @Param('soPB') soPB: string) {
    if (!STORED_VERSION_NUMBER_PATTERN.test(soPB))
      throw new AppException(INTEGRATION_ERRORS.PROGRAM_NOT_FOUND);
    return this.api.programVersion(maCT, soPB);
  }

  @Get('hoc-phan/:maHP/de-cuong')
  @IntegrationResourceOf('SYLLABUS')
  @ApiOperation({
    operationId: 'ddutV1GetSyllabus',
    summary: 'Đề cương học phần đã ghim trong phiên bản chương trình chỉ rõ',
  })
  @ApiOkResponse({ type: DdutSyllabusDto })
  syllabus(@Param('maHP') maHP: string, @Query() query: DdutSyllabusQueryDto) {
    return this.api.syllabus(maHP, query);
  }

  @Get('hoc-phan/:maHP/de-cuong/tep/:tenTep')
  @IntegrationResourceOf('SYLLABUS')
  @ApiOperation({
    operationId: 'ddutV1DownloadSyllabusAttachment',
    summary: 'Tải tệp đính kèm trong đề cương đã ghim của phiên bản chương trình',
  })
  @ApiProduces(...ATTACHMENT_MIMES)
  @ApiOkResponse({
    description: 'Tệp đính kèm đề cương (nhị phân)',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiResponse({ status: 400, description: 'Thiếu hoặc sai tham số truy vấn.' })
  @ApiResponse({
    status: 401,
    description: 'Khóa API không hợp lệ hoặc đã bị khóa.',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy phiên bản, đề cương hoặc tệp đính kèm.',
  })
  @ApiResponse({
    status: 409,
    description: 'Có nhiều tệp đính kèm trùng tên trong đề cương.',
  })
  @ApiResponse({
    status: 429,
    description: 'Vượt giới hạn số lần gọi mỗi phút.',
  })
  async syllabusAttachment(
    @Param('maHP') maHP: string,
    @Param('tenTep') tenTep: string,
    @Query() query: DdutSyllabusQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.api.openSyllabusAttachment(maHP, tenTep, query);
    return sendFile(res, file.stream, file.fileName, file.mime);
  }
}
