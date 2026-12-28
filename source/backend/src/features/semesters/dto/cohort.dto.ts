import { SupersedingVersionDto } from '../../../shared/releases/corrected-version.js';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import {
  ChangeRequestStatus,
  ChangeRequestType,
  ProgramVersionStatus,
} from '../../../generated/prisma/client.js';
import { emptyToNullUpperCase } from '../../../shared/dtos/transforms.js';

export const COHORT_LIMITS = {
  BULK_VERSIONS_MAX: 300,
  CODE_MAX: 30,
  YEAR_MIN: 1900,
  YEAR_MAX: 2200,
} as const;

export class CreateCohortDto {
  @ApiPropertyOptional({
    example: 'K2026',
    nullable: true,
    type: String,
    description:
      'Để trống để hệ thống tự sinh theo năm tuyển sinh (vd: K2026).',
  })
  @Transform(emptyToNullUpperCase)
  @IsOptional()
  @IsString()
  @Length(1, COHORT_LIMITS.CODE_MAX)
  cohortCode?: string | null;

  @ApiProperty({ example: 2026 })
  @Type(() => Number)
  @IsInt()
  @Min(COHORT_LIMITS.YEAR_MIN)
  @Max(COHORT_LIMITS.YEAR_MAX)
  intakeYear!: number;
}

export class UpdateCohortDto extends PartialType(CreateCohortDto) {}

export class CohortDetailSummaryDto {
  @ApiProperty() id!: string;
  @ApiProperty() cohortCode!: string;
  @ApiProperty() intakeYear!: number;
}

export class CohortDetailCountsDto {
  @ApiProperty() programs!: number;
  @ApiPropertyOptional() students?: number;
  @ApiProperty() semesters!: number;
  @ApiProperty() changeRequests!: number;
}

export class CohortProgramVersionDto {
  @ApiPropertyOptional({ type: SupersedingVersionDto, nullable: true })
  supersededByVersion?: SupersedingVersionDto | null;
  @ApiProperty() id!: string;
  @ApiProperty() programId!: string;
  @ApiProperty() programCode!: string;
  @ApiProperty() programName!: string;
  @ApiProperty() versionId!: string;
  @ApiProperty({ type: String, nullable: true }) versionNumber!: string | null;
  @ApiProperty({ enum: ProgramVersionStatus })
  versionStatus!: ProgramVersionStatus;
  @ApiProperty({ type: String, nullable: true }) decisionNumber!: string | null;
  @ApiProperty() fromSemesterId!: string;
  @ApiProperty() fromSemesterCode!: string;
  @ApiProperty() fromAcademicYear!: string;
  @ApiProperty({ format: 'date', type: String, nullable: true })
  fromSemesterStartDate!: string | null;
  @ApiProperty() fromSemesterStartDateEstimated!: boolean;
  @ApiProperty({ format: 'date-time', type: String, nullable: true })
  disabledAt!: string | null;
  @ApiPropertyOptional() scheduleRevision?: string;
  @ApiPropertyOptional() studentCount?: number;
}

export class CohortSemesterItemDto {
  @ApiProperty() id!: string;
  @ApiProperty() semesterCode!: string;
  @ApiProperty() academicYear!: string;
  @ApiProperty() termInYear!: number;
  @ApiProperty({ type: String, nullable: true }) startDate!: string | null;
  @ApiProperty() startDateEstimated!: boolean;
}

export class CohortChangeRequestDto {
  @ApiProperty() id!: string;
  @ApiProperty() requestCode!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: ChangeRequestType }) requestType!: ChangeRequestType;
  @ApiProperty({ enum: ChangeRequestStatus }) status!: ChangeRequestStatus;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class CohortDetailDto {
  @ApiProperty({ type: CohortDetailSummaryDto })
  cohort!: CohortDetailSummaryDto;

  @ApiProperty({ type: CohortDetailCountsDto })
  counts!: CohortDetailCountsDto;

  @ApiProperty({ type: [CohortProgramVersionDto] })
  programVersions!: CohortProgramVersionDto[];

  @ApiProperty({ type: [CohortSemesterItemDto] })
  semesters!: CohortSemesterItemDto[];

  @ApiProperty({ type: [CohortChangeRequestDto] })
  changeRequests!: CohortChangeRequestDto[];
}

export class CohortBulkAssignVersionOptionDto {
  @ApiProperty() versionId!: string;
  @ApiProperty({ type: String, nullable: true }) versionNumber!: string | null;
  @ApiProperty({
    enum: ProgramVersionStatus,
    enumName: 'ProgramVersionStatus',
  })
  status!: ProgramVersionStatus;
  @ApiProperty({ type: String, nullable: true }) decisionNumber!: string | null;
  @ApiProperty({ type: String, nullable: true })
  effectiveSemesterCode!: string | null;
  @ApiProperty({ type: String, nullable: true })
  effectiveSemesterStartDate!: string | null;
  @ApiProperty() assignmentDisabled!: boolean;
}

export class CohortBulkAssignPreviewItemDto {
  @ApiProperty() programId!: string;
  @ApiProperty() programCode!: string;
  @ApiProperty() programName!: string;
  @ApiProperty() facultyName!: string;
  @ApiProperty() activeVersionId!: string;
  @ApiProperty({ type: String, nullable: true }) versionNumber!: string | null;
  @ApiPropertyOptional({
    enum: ProgramVersionStatus,
    enumName: 'ProgramVersionStatus',
  })
  versionStatus?: ProgramVersionStatus;
  @ApiProperty({ type: String, nullable: true }) decisionNumber!: string | null;
  @ApiProperty({ type: String, nullable: true })
  effectiveSemesterStartDate!: string | null;
  @ApiProperty() alreadyAssigned!: boolean;
  @ApiPropertyOptional({
    type: Boolean,
    description:
      'Dòng gán của khóa với đúng phiên bản hiện hành đã bị vô hiệu hóa. Chỉ có thể khôi phục từ lịch sử gán.',
  })
  assignmentDisabled?: boolean;
  @ApiProperty({ type: String, nullable: true })
  assignedVersionNumber!: string | null;
  @ApiProperty({
    type: [Number],
    description:
      'Các năm/khóa trước đã áp dụng chương trình đào tạo này (dùng để lọc đơn theo 1 năm khi clone sang khóa mới).',
  })
  appliedIntakeYears!: number[];
  @ApiPropertyOptional({
    type: [CohortBulkAssignVersionOptionDto],
    description:
      'Danh sách phiên bản đã ban hành (ACTIVE và PENDING chờ hiệu lực) có thể chọn cho CTĐT này theo học kỳ áp dụng.',
  })
  candidateVersions?: CohortBulkAssignVersionOptionDto[];
}

export class BulkAssignCohortProgramsDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  fromSemesterId!: string;

  @ApiProperty({
    type: [String],
    minItems: 1,
    maxItems: COHORT_LIMITS.BULK_VERSIONS_MAX,
    uniqueItems: true,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(COHORT_LIMITS.BULK_VERSIONS_MAX, {
    message: 'Chọn tối đa 300 chương trình mỗi lần gán.',
  })
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  versionIds!: string[];
}

export class BulkAssignCohortProgramsResultDto {
  @ApiProperty() assigned!: number;
  @ApiProperty() skipped!: number;
}
