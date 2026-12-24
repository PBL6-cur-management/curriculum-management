import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { SyllabusMaterialKind } from '../../../generated/prisma/client.js';
import { INTEGRATION } from '../../../shared/integration-access/integration.constants.js';
import { VERSION_NUMBER_PATTERN } from '../../../shared/releases/version-number.js';
import { DdutCourseRefDto, DdutMetaDto } from './ddut-course.dto.js';

export * from './ddut-course.dto.js';

export class DdutSyllabusQueryDto {
  @ApiProperty({
    description: 'Mã chương trình (chọn theo phiên bản).',
  })
  @IsString()
  @MaxLength(INTEGRATION.CODE_MAX)
  program!: string;

  @ApiProperty({ example: '1.0' })
  @Matches(VERSION_NUMBER_PATTERN)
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

export class DdutCurriculumItemDto {
  @ApiProperty({ type: String, nullable: true }) trackCode!: string | null;
  @ApiProperty({ type: DdutCourseRefDto }) course!: DdutCourseRefDto;
  @ApiProperty() credits!: string;
  @ApiProperty() sortOrder!: number;
  @ApiProperty({ type: String, nullable: true }) blockSymbol!: string | null;
  @ApiProperty() isElective!: boolean;
  @ApiProperty({ type: String, nullable: true }) electiveGroupCode!:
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
