import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { SyllabusMaterialKind } from '../../../generated/prisma/client.js';
import { trimString } from '../../../shared/dtos/transforms.js';
import { INTEGRATION } from '../../../shared/integration-access/integration.constants.js';
import { PageQueryDto } from '../../../shared/pagination/page-query.dto.js';
import { STORED_VERSION_NUMBER_PATTERN } from '../../../shared/releases/version-number.js';
import { DdutCourseRefDto, DdutMetaDto } from './ddut-course.dto.js';

export * from './ddut-course.dto.js';

export class DdutSemesterItemDto {
  @ApiProperty() semesterCode!: string;
  @ApiProperty() academicYear!: string;
  @ApiProperty() termInYear!: number;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  startDate!: string | null;
  @ApiProperty() startDateEstimated!: boolean;
  @ApiProperty() isStarted!: boolean;
}

export class DdutSemesterListDto {
  @ApiProperty({ type: DdutMetaDto }) meta!: DdutMetaDto;
  @ApiProperty({ type: [DdutSemesterItemDto] })
  items!: DdutSemesterItemDto[];
}

export class DdutCohortItemDto {
  @ApiProperty() cohortCode!: string;
  @ApiProperty() intakeYear!: number;
  @ApiProperty() programCount!: number;
}

export class DdutCohortListDto {
  @ApiProperty({ type: DdutMetaDto }) meta!: DdutMetaDto;
  @ApiProperty({ type: [DdutCohortItemDto] })
  items!: DdutCohortItemDto[];
}

export class DdutProgramCatalogQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    description: 'Mã khóa tuyển sinh (vd K2025, K2026) để lọc phiên bản áp dụng.',
    maxLength: INTEGRATION.CODE_MAX,
  })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(INTEGRATION.CODE_MAX)
  cohortCode?: string;

  @ApiPropertyOptional({
    description: 'Mã học kỳ (vd 2610) để xác định phiên bản CTĐT đang hiệu lực.',
    maxLength: INTEGRATION.CODE_MAX,
  })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(INTEGRATION.CODE_MAX)
  semesterCode?: string;

  @ApiPropertyOptional({
    description: 'Mã khoa quản lý chương trình đào tạo (unitCode).',
    maxLength: INTEGRATION.CODE_MAX,
  })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(INTEGRATION.CODE_MAX)
  facultyCode?: string;

  @ApiPropertyOptional({
    description: 'Từ khóa tìm theo mã/tên chương trình hoặc tên ngành.',
    maxLength: INTEGRATION.CODE_MAX,
  })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(INTEGRATION.CODE_MAX)
  search?: string;
}

export class DdutProgramCatalogItemDto {
  @ApiProperty() programCode!: string;
  @ApiProperty() programName!: string;
  @ApiProperty() majorCode!: string;
  @ApiProperty() majorName!: string;
  @ApiProperty() facultyCode!: string;
  @ApiProperty() facultyName!: string;
  @ApiProperty() versionNumber!: string;
  @ApiProperty({ enum: ['PENDING', 'ACTIVE', 'HISTORICAL'] })
  versionStatus!: 'PENDING' | 'ACTIVE' | 'HISTORICAL';
  @ApiProperty({ type: String, nullable: true }) decisionNumber!: string | null;
  @ApiProperty({ type: String, nullable: true }) effectiveSemesterCode!:
    string | null;
  @ApiProperty() totalCredits!: string;
  @ApiProperty() trackCount!: number;
}

export class DdutProgramCatalogPageDto {
  @ApiProperty({ type: DdutMetaDto }) meta!: DdutMetaDto;
  @ApiProperty({ type: String, nullable: true }) cohortCode!: string | null;
  @ApiProperty({ type: String, nullable: true }) semesterCode!: string | null;
  @ApiProperty({ type: [DdutProgramCatalogItemDto] })
  items!: DdutProgramCatalogItemDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

export class DdutSyllabusQueryDto {
  @ApiProperty({
    description: 'Mã chương trình (chọn theo phiên bản).',
  })
  @IsString()
  @MaxLength(INTEGRATION.CODE_MAX)
  program!: string;

  @ApiProperty({ example: '1.0' })
  @Matches(STORED_VERSION_NUMBER_PATTERN)
  programVersion!: string;

  @ApiPropertyOptional({
    description:
      'Mã định hướng của học phần. Nếu bỏ trống, ưu tiên khung chung.',
  })
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(INTEGRATION.CODE_MAX)
  trackCode?: string;
}

export class DdutRequisiteDto {
  @ApiProperty({ type: DdutCourseRefDto }) sourceCourse!: DdutCourseRefDto;
  @ApiProperty({ enum: ['PRIOR', 'PREREQUISITE', 'COREQUISITE'] })
  relationType!: 'PRIOR' | 'PREREQUISITE' | 'COREQUISITE';
  @ApiProperty({ type: String, nullable: true }) minScore!: string | null;
}

export class DdutTrackDto {
  @ApiProperty() trackCode!: string;
  @ApiProperty() trackName!: string;
  @ApiProperty({ type: String, nullable: true }) englishName!: string | null;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty() sortOrder!: number;
  @ApiProperty({ type: String, nullable: true }) compulsoryCredits!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) electiveCredits!:
    string | null;
}

export class DdutCurriculumItemDto {
  @ApiProperty({ type: String, nullable: true }) trackCode!: string | null;
  @ApiProperty({ type: String, nullable: true }) trackName!: string | null;
  @ApiProperty({ type: DdutCourseRefDto }) course!: DdutCourseRefDto;
  @ApiProperty() credits!: string;
  @ApiProperty() sortOrder!: number;
  @ApiProperty({ type: String, nullable: true }) blockSymbol!: string | null;
  @ApiProperty() isElective!: boolean;
  @ApiProperty({ type: String, nullable: true }) electiveGroupCode!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) electiveGroupName!:
    string | null;
  @ApiProperty() htDa!: boolean;
  @ApiProperty() tqDa!: boolean;
  @ApiProperty({ type: String, nullable: true }) minStudiedScore!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) minTransferScore!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiProperty() hasSyllabus!: boolean;
  @ApiProperty({ type: [DdutRequisiteDto] }) requisites!: DdutRequisiteDto[];
}

export class DdutPlannedSemesterDto {
  @ApiProperty() plannedSemester!: number;
  @ApiProperty({ type: [DdutCurriculumItemDto] })
  items!: DdutCurriculumItemDto[];
}

export class DdutElectiveGroupDto {
  @ApiProperty() groupCode!: string;
  @ApiProperty() groupName!: string;
  @ApiProperty({ type: String, nullable: true }) minCredits!: string | null;
  @ApiProperty({ type: Number, nullable: true }) minCourses!: number | null;
}

export class DdutPloDto {
  @ApiProperty() ploCode!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ type: String, nullable: true }) competencyGroup!:
    string | null;
  @ApiProperty() sortOrder!: number;
}

export class DdutProgramVersionDto {
  @ApiProperty({ type: DdutMetaDto }) meta!: DdutMetaDto;
  @ApiProperty() programCode!: string;
  @ApiProperty() programName!: string;
  @ApiProperty() majorCode!: string;
  @ApiProperty() majorName!: string;
  @ApiProperty() versionNumber!: string;
  @ApiProperty({ enum: ['PENDING', 'ACTIVE', 'HISTORICAL'] })
  status!: 'PENDING' | 'ACTIVE' | 'HISTORICAL';
  @ApiProperty({ type: String, nullable: true }) decisionNumber!: string | null;
  @ApiProperty() semesterCount!: number;
  @ApiProperty() totalCredits!: string;
  @ApiProperty() compulsoryCredits!: string;
  @ApiProperty() electiveCredits!: string;
  @ApiProperty({ format: 'date-time' }) publishedAt!: string;
  @ApiProperty({ type: String, nullable: true }) effectiveSemesterCode!:
    string | null;
  @ApiProperty({ type: [DdutTrackDto] }) tracks!: DdutTrackDto[];
  @ApiProperty({ type: [DdutPlannedSemesterDto] })
  semesters!: DdutPlannedSemesterDto[];
  @ApiProperty({ type: [DdutElectiveGroupDto] })
  electiveGroups!: DdutElectiveGroupDto[];
  @ApiProperty({ type: [DdutPloDto] }) plos!: DdutPloDto[];
}

export class DdutSyllabusContextDto {
  @ApiProperty() programCode!: string;
  @ApiProperty({ type: String, nullable: true }) versionNumber!: string | null;
}

export class DdutCloDto {
  @ApiProperty() cloCode!: string;
  @ApiProperty() description!: string;
}

export class DdutWeekDto {
  @ApiProperty() weekLabel!: string;
  @ApiProperty() content!: string;
}

export class DdutAssessmentDto {
  @ApiProperty() componentCode!: string;
  @ApiProperty() componentName!: string;
  @ApiProperty() weight!: string;
  @ApiProperty({ type: String, nullable: true }) assessmentForm!: string | null;
}

export class DdutSyllabusAttachmentDto {
  @ApiProperty() fileName!: string;
  @ApiProperty({ enum: SyllabusMaterialKind, enumName: 'SyllabusMaterialKind' })
  materialKind!: SyllabusMaterialKind;
  @ApiProperty() sizeBytes!: number;
}

export class DdutSyllabusLecturerDto {
  @ApiProperty() fullName!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: String, nullable: true }) department!: string | null;
  @ApiProperty() isPrimary!: boolean;
}

const TIME_ALLOCATION_FIELD_SCHEMA = {
  oneOf: [{ type: 'string' }, { type: 'number' }],
  nullable: true,
};

export class TimeAllocationDto {
  @ApiPropertyOptional(TIME_ALLOCATION_FIELD_SCHEMA)
  theory?: string | number | null;

  @ApiPropertyOptional(TIME_ALLOCATION_FIELD_SCHEMA)
  pbl?: string | number | null;

  @ApiPropertyOptional(TIME_ALLOCATION_FIELD_SCHEMA)
  practice?: string | number | null;

  @ApiPropertyOptional(TIME_ALLOCATION_FIELD_SCHEMA)
  internship?: string | number | null;

  @ApiPropertyOptional(TIME_ALLOCATION_FIELD_SCHEMA)
  project?: string | number | null;

  @ApiPropertyOptional(TIME_ALLOCATION_FIELD_SCHEMA)
  selfStudy?: string | number | null;
}

export class DdutSyllabusContentDto {
  @ApiProperty() courseCode!: string;
  @ApiProperty() courseName!: string;
  @ApiProperty() credits!: string;
  @ApiProperty() revisionNumber!: number;
  @ApiProperty({ type: String, nullable: true }) publishedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) courseDescription!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) objectives!: string | null;
  @ApiProperty({ type: String, nullable: true }) teachingMethods!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) assessmentMethods!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) references!: string | null;
  @ApiProperty({ type: String, nullable: true }) primaryReferences!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) studentDuties!: string | null;
  @ApiProperty({ type: String, nullable: true }) academicEthics!: string | null;
  @ApiProperty({ type: String, nullable: true }) otherContent!: string | null;
  @ApiProperty({ type: TimeAllocationDto, nullable: true })
  timeAllocation!: TimeAllocationDto | null;
  @ApiProperty({ type: [DdutSyllabusLecturerDto] })
  lecturers!: DdutSyllabusLecturerDto[];
  @ApiProperty({ type: [DdutCloDto] }) clos!: DdutCloDto[];
  @ApiProperty({ type: [DdutWeekDto] }) weeks!: DdutWeekDto[];
  @ApiProperty({ type: [DdutAssessmentDto] })
  assessments!: DdutAssessmentDto[];
  @ApiProperty({ type: [DdutSyllabusAttachmentDto] })
  attachments!: DdutSyllabusAttachmentDto[];
}

export class DdutSyllabusDto {
  @ApiProperty({ type: DdutMetaDto }) meta!: DdutMetaDto;
  @ApiProperty({ type: DdutSyllabusContextDto })
  context!: DdutSyllabusContextDto;
  @ApiProperty({ type: DdutSyllabusContentDto })
  syllabus!: DdutSyllabusContentDto;
}
