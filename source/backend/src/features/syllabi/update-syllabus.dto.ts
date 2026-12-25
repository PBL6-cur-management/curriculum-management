import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { SYLLABUS_SECTION_FIELDS } from '../../shared/syllabi/syllabus-sections.js';
import { SYLLABUS_LIMITS } from './syllabus.errors.js';

export class SyllabusTimeAllocationDto {
  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  theory?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  pbl?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  practice?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  internship?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  project?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  selfStudy?: string | null;
}

export class SyllabusApprovalSignersDto {
  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  facultyDean?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  programDirector?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  compiler?: string | null;
}

// Every field is optional: only the sections sent change (two people may edit different sections).
// null clears a section; the HTML is sanitized on save.
export class UpdateSyllabusDto {
  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(SYLLABUS_LIMITS.RICH_TEXT_MAX)
  courseDescription?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(SYLLABUS_LIMITS.RICH_TEXT_MAX)
  englishDescription?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(SYLLABUS_LIMITS.RICH_TEXT_MAX)
  objectives?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(SYLLABUS_LIMITS.RICH_TEXT_MAX)
  studentDuties?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(SYLLABUS_LIMITS.RICH_TEXT_MAX)
  teachingMethods?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(SYLLABUS_LIMITS.RICH_TEXT_MAX)
  assessmentMethods?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(SYLLABUS_LIMITS.RICH_TEXT_MAX)
  primaryReferences?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(SYLLABUS_LIMITS.RICH_TEXT_MAX)
  references?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(SYLLABUS_LIMITS.RICH_TEXT_MAX)
  academicEthics?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(SYLLABUS_LIMITS.RICH_TEXT_MAX)
  otherContent?: string | null;

  @ApiPropertyOptional({ type: SyllabusTimeAllocationDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SyllabusTimeAllocationDto)
  timeAllocation?: SyllabusTimeAllocationDto | null;

  @ApiPropertyOptional({ type: SyllabusApprovalSignersDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => SyllabusApprovalSignersDto)
  approvalSigners?: SyllabusApprovalSignersDto | null;
}

export { SYLLABUS_SECTION_FIELDS };

// The shared list must stay a subset of this DTO's fields.
export const SECTION_FIELDS_CHECK: readonly (keyof UpdateSyllabusDto)[] =
  SYLLABUS_SECTION_FIELDS;
