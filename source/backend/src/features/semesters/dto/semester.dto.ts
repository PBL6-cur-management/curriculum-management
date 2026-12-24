import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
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
import { emptyToNull, trimString } from '../../../shared/dtos/transforms.js';
import { ISO_DAY_LENGTH } from '../../../shared/time/today.js';

export const SEMESTER_LIMITS = {
  CODE_MAX: 30,
  YEAR_MAX: 20,
  TERM_MIN: 1,
  TERM_MAX: 4,
} as const;

export class CreateSemesterDto {
  @ApiPropertyOptional({
    example: '2610',
    nullable: true,
    type: String,
    description:
      'Để trống để hệ thống tự sinh theo chuẩn DUT (vd: 2026-2027 HK1 → 2610, HK Hè → 2621).',
  })
  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @Length(1, SEMESTER_LIMITS.CODE_MAX)
  semesterCode?: string | null;

  @ApiProperty({ example: '2026-2027' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @Length(1, SEMESTER_LIMITS.YEAR_MAX)
  academicYear!: string;

  @ApiProperty({ minimum: SEMESTER_LIMITS.TERM_MIN })
  @Type(() => Number)
  @IsInt()
  @Min(SEMESTER_LIMITS.TERM_MIN)
  @Max(SEMESTER_LIMITS.TERM_MAX)
  termInYear!: number;

  @ApiPropertyOptional({ format: 'date', nullable: true, type: String })
  @Transform(emptyToNull)
  @IsOptional()
  @IsISO8601({ strict: true })
  @Length(ISO_DAY_LENGTH, ISO_DAY_LENGTH)
  startDate?: string | null;
}

export class UpdateSemesterDto extends PartialType(CreateSemesterDto) {}

export class SemesterDetailSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  semesterCode!: string;

  @ApiProperty()
  academicYear!: string;

  @ApiProperty()
  term!: number;

  @ApiProperty({ format: 'date', nullable: true, type: String })
  startDate!: string | null;

  @ApiProperty()
  startDateEstimated!: boolean;
}

export class SemesterDetailCountsDto {
  @ApiProperty()
  releasedVersions!: number;

  @ApiProperty()
  cohortAssignments!: number;

  @ApiProperty()
  changeRequests!: number;

  @ApiPropertyOptional()
  enrollmentsStarted?: number;

  @ApiPropertyOptional()
  classSections?: number;

  @ApiPropertyOptional()
  activeStudents?: number;
}

export class SemesterReleasedVersionItemDto {
  @ApiProperty()
  versionId!: string;

  @ApiProperty()
  programId!: string;

  @ApiProperty()
  programCode!: string;

  @ApiProperty()
  programName!: string;

  @ApiProperty({ nullable: true, type: String })
  versionNumber!: string | null;

  @ApiProperty({ nullable: true, type: String })
  decisionNumber!: string | null;

  @ApiProperty({ enum: ProgramVersionStatus })
  status!: ProgramVersionStatus;

  @ApiPropertyOptional()
  issuedInThisSemester?: boolean;
}

export class SemesterCohortAssignmentItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  cohortCode!: string;

  @ApiProperty()
  intakeYear!: number;

  @ApiProperty()
  programId!: string;

  @ApiProperty()
  programCode!: string;

  @ApiProperty()
  programName!: string;

  @ApiProperty()
  versionId!: string;

  @ApiProperty({ nullable: true, type: String })
  versionNumber!: string | null;

  @ApiProperty({ nullable: true, type: String })
  decisionNumber!: string | null;
}

export class SemesterChangeRequestItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  requestCode!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ enum: ChangeRequestType })
  requestType!: ChangeRequestType;

  @ApiProperty({ enum: ChangeRequestStatus })
  status!: ChangeRequestStatus;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class SemesterDetailDto {
  @ApiProperty({ type: SemesterDetailSummaryDto })
  semester!: SemesterDetailSummaryDto;

  @ApiProperty({ type: SemesterDetailCountsDto })
  counts!: SemesterDetailCountsDto;

  @ApiProperty({ type: [SemesterReleasedVersionItemDto] })
  releasedVersions!: SemesterReleasedVersionItemDto[];

  @ApiProperty({ type: [SemesterCohortAssignmentItemDto] })
  cohortAssignments!: SemesterCohortAssignmentItemDto[];

  @ApiProperty({ type: [SemesterChangeRequestItemDto] })
  changeRequests!: SemesterChangeRequestItemDto[];
}
