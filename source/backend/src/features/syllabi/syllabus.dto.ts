import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import {
  CourseRelationType,
  CourseStatus,
  SyllabusStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import { EDIT_PATHS, type EditPath } from '../../shared/authz/edit-path.js';
import { CourseUsageDto } from '../../shared/courses/course-usage.dto.js';
import { toWireDecimal } from '../../shared/decimal/decimal.js';
import { USER_REF_SELECT } from '../../shared/dtos/ref.dto.js';
import { RequestRefDto } from '../../shared/change-requests/request-ref.dto.js';
import {
  REQUEST_DRAFT_SELECT,
  toRequestRef,
} from '../../shared/change-requests/request-draft.js';
import {
  SemesterDto,
  toSemesterDto,
} from '../../shared/releases/semester.dto.js';
import { toIsoDay } from '../../shared/time/today.js';
import type { SyllabusCourseRow } from './syllabus-access.js';
import {
  AttachmentRulesDto,
  SyllabusAttachmentDto,
  toAttachmentDto,
} from './syllabus-attachment.dto.js';
import { CLO_INCLUDE, CloDto, toCloDto } from './clo.dto.js';
import {
  ASSESSMENT_COMPONENT_ORDER,
  ASSESSMENT_INCLUDE,
  GradeFormulaDto,
  toGradeFormulaDto,
} from './grade-formula.dto.js';
import {
  toWeeklyContentDto,
  WEEKLY_CONTENT_INCLUDE,
  WeeklyContentDto,
} from './weekly-content.dto.js';

import {
  SyllabusApprovalSignersDto,
  SyllabusTimeAllocationDto,
} from './update-syllabus.dto.js';

export class SyllabusCourseDto {
  @ApiProperty() id!: string;
  @ApiProperty() courseCode!: string;
  @ApiProperty({ nullable: true, type: String }) courseSymbol!: string | null;
  @ApiProperty() courseName!: string;
  @ApiProperty({ nullable: true, type: String }) englishName!: string | null;
  @ApiProperty({ example: '3' }) credits!: string;
  @ApiProperty({ enum: CourseStatus, enumName: 'CourseStatus' })
  status!: CourseStatus;
  @ApiProperty({ nullable: true, type: String })
  knowledgeBlockName!: string | null;
  @ApiProperty({ nullable: true, type: String })
  ownerFacultyName!: string | null;
  @ApiProperty({ nullable: true, type: String })
  ownerGroupName!: string | null;
  @ApiProperty({ nullable: true, type: String })
  primaryLecturerName!: string | null;
  @ApiProperty({ type: [String] })
  coLecturerNames!: string[];
  @ApiProperty({ type: [String] }) prerequisites!: string[];
  @ApiProperty({ type: [String] }) priorCourses!: string[];
  @ApiProperty({ type: [String] }) corequisites!: string[];
}

const NULLABLE_HTML = {
  nullable: true,
  type: String,
  description: 'Sanitized HTML; null = empty section',
} as const;

export class SyllabusDto {
  @ApiProperty() id!: string;
  @ApiProperty({
    nullable: true,
    type: Number,
    description: 'Null on the working copy of a change request',
  })
  revisionNumber!: number | null;
  @ApiProperty({ enum: SyllabusStatus, enumName: 'SyllabusStatus' })
  status!: SyllabusStatus;
  @ApiProperty({ type: RequestRefDto, nullable: true })
  sourceRequest!: RequestRefDto | null;
  @ApiProperty(NULLABLE_HTML) courseDescription!: string | null;
  @ApiProperty(NULLABLE_HTML) englishDescription!: string | null;
  @ApiProperty(NULLABLE_HTML) objectives!: string | null;
  @ApiProperty(NULLABLE_HTML) studentDuties!: string | null;
  @ApiProperty(NULLABLE_HTML) teachingMethods!: string | null;
  @ApiProperty(NULLABLE_HTML) assessmentMethods!: string | null;
  @ApiProperty(NULLABLE_HTML) primaryReferences!: string | null;
  @ApiProperty(NULLABLE_HTML) references!: string | null;
  @ApiProperty(NULLABLE_HTML) academicEthics!: string | null;
  @ApiProperty(NULLABLE_HTML) otherContent!: string | null;
  @ApiProperty({ type: SyllabusTimeAllocationDto, nullable: true })
  timeAllocation!: SyllabusTimeAllocationDto | null;
  @ApiProperty({ type: SyllabusApprovalSignersDto, nullable: true })
  approvalSigners!: SyllabusApprovalSignersDto | null;
  @ApiProperty({ nullable: true, type: String }) publishedAt!: string | null;
  @ApiProperty({ type: SemesterDto, nullable: true })
  effectiveSemester!: SemesterDto | null;
  @ApiProperty({ nullable: true, type: String }) documentNumber!: string | null;
  @ApiProperty({ nullable: true, type: String, format: 'date' })
  signedDate!: string | null;
  @ApiProperty() updatedAt!: string;
  @ApiProperty({ type: [WeeklyContentDto] })
  weeklyContents!: WeeklyContentDto[];
  @ApiProperty({ type: [SyllabusAttachmentDto] })
  attachments!: SyllabusAttachmentDto[];
  @ApiProperty({ type: [CloDto] })
  clos!: CloDto[];
  @ApiProperty({
    type: GradeFormulaDto,
    description: 'Empty aggregate when the revision has no formula',
  })
  gradingFormula!: GradeFormulaDto;
}

export class SyllabusVersionRefDto {
  @ApiProperty() id!: string;
  @ApiProperty() programId!: string;
  @ApiProperty() programCode!: string;
  @ApiProperty({ nullable: true, type: String }) versionNumber!: string | null;
}

export class CourseSyllabusQueryDto {
  @ApiPropertyOptional({
    description: "A change request's id: show its working copy as the Draft",
  })
  @IsOptional()
  @IsString()
  requestId?: string;

  @ApiPropertyOptional({
    description:
      'A program version whose curriculum holds the course: show the revision that version pins as the published one',
  })
  @IsOptional()
  @IsString()
  versionId?: string;
}

export class CourseSyllabusDto {
  @ApiProperty({ type: SyllabusCourseDto }) course!: SyllabusCourseDto;
  @ApiProperty({ type: [CourseUsageDto] }) programsUsing!: CourseUsageDto[];
  @ApiProperty({ type: SyllabusDto, nullable: true })
  published!: SyllabusDto | null;
  @ApiProperty({
    type: [SyllabusDto],
    description: 'Đã duyệt, chờ đến học kỳ có hiệu lực',
  })
  pendingRevisions!: SyllabusDto[];
  @ApiProperty({ type: SyllabusDto, nullable: true })
  draft!: SyllabusDto | null;
  @ApiProperty() canCreate!: boolean;
  @ApiProperty({
    description: 'A Draft exists and its CLOs are directly editable',
  })
  canEditClos!: boolean;
  @ApiProperty({ enum: EDIT_PATHS, enumName: 'EditPath', nullable: true })
  editPath!: EditPath | null;
  @ApiProperty({
    enum: EDIT_PATHS,
    enumName: 'EditPath',
    nullable: true,
    description:
      'Path for the grade formula and assessment mappings (gradingFormula.edit); null when there is no such cell or in a pinned read',
  })
  gradingEditPath!: EditPath | null;
  @ApiProperty({
    description: 'A Draft exists and its grade formula is directly editable',
  })
  canEditGradingFormula!: boolean;
  @ApiProperty({ type: AttachmentRulesDto })
  attachmentRules!: AttachmentRulesDto;
  @ApiProperty({
    description:
      'The caller may add a signed file to the published revision (files are only ever added once a revision is published)',
  })
  canAttachToPublished!: boolean;
  @ApiProperty({
    type: SyllabusVersionRefDto,
    nullable: true,
    description: 'Set when the answer is the revision pinned by this version',
  })
  version!: SyllabusVersionRefDto | null;
}

export class SyllabusHistoryItemDto {
  @ApiProperty() id!: string;
  @ApiProperty({ nullable: true, type: Number }) revisionNumber!: number | null;
  @ApiProperty({ enum: SyllabusStatus, enumName: 'SyllabusStatus' })
  status!: SyllabusStatus;
  @ApiProperty({ type: SemesterDto, nullable: true })
  effectiveSemester!: SemesterDto | null;
  @ApiProperty({ nullable: true, type: String }) documentNumber!: string | null;
  @ApiProperty({ nullable: true, type: String, format: 'date' })
  signedDate!: string | null;
  @ApiProperty({ nullable: true, type: String }) publishedAt!: string | null;
  @ApiProperty({ nullable: true, type: String })
  originRequestId!: string | null;
  @ApiProperty() attachmentCount!: number;
}

export const SYLLABUS_INCLUDE = {
  ...REQUEST_DRAFT_SELECT,
  effectiveSemester: true,
  weeklyContents: {
    include: WEEKLY_CONTENT_INCLUDE,
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  },
  attachments: {
    include: { uploadedBy: { select: USER_REF_SELECT } },
    orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
  },
  clos: {
    include: CLO_INCLUDE,
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  },
  assessmentComponents: {
    include: ASSESSMENT_INCLUDE,
    orderBy: [...ASSESSMENT_COMPONENT_ORDER],
  },
} as const satisfies Prisma.SyllabusInclude;
export type SyllabusRow = Prisma.SyllabusGetPayload<{
  include: typeof SYLLABUS_INCLUDE;
}>;

export function toSyllabusCourseDto(row: SyllabusCourseRow): SyllabusCourseDto {
  const lecturers = row.lecturers ?? [];
  const primary = lecturers.find((l) => l.isPrimary) ?? null;
  const coLecturers = lecturers
    .filter((l) => !l.isPrimary)
    .map((l) => l.lecturer.fullName);
  const relations = row.relationsAsTarget ?? [];
  const formatRelations = (type: CourseRelationType): string[] => {
    const courses = relations
      .filter(({ relationType }) => relationType === type)
      .map(({ sourceCourse }) => sourceCourse);
    if (type === CourseRelationType.COREQUISITE) {
      courses.push(
        ...(row.relationsAsSource ?? [])
          .filter(({ relationType }) => relationType === type)
          .map(({ targetCourse }) => targetCourse),
      );
    }
    return [
      ...new Map(courses.map((course) => [course.courseCode, course])).values(),
    ]
      .sort((a, b) => a.courseCode.localeCompare(b.courseCode))
      .map((course) => `${course.courseCode} — ${course.courseName}`);
  };
  return {
    id: row.id,
    courseCode: row.courseCode,
    courseSymbol: row.courseSymbol ?? null,
    courseName: row.courseName,
    englishName: row.englishName,
    credits: toWireDecimal(row.credits),
    status: row.status,
    knowledgeBlockName: row.knowledgeBlock?.blockName ?? null,
    ownerFacultyName: row.ownerFaculty?.unitName ?? null,
    ownerGroupName: row.ownerGroup?.groupName ?? null,
    primaryLecturerName: primary?.lecturer.fullName ?? null,
    coLecturerNames: coLecturers,
    prerequisites: formatRelations(CourseRelationType.PREREQUISITE),
    priorCourses: formatRelations(CourseRelationType.PRIOR),
    corequisites: formatRelations(CourseRelationType.COREQUISITE),
  };
}

export function toSyllabusDto(
  row: SyllabusRow,
  canDeleteFrom: (uploadedById: string) => boolean,
): SyllabusDto {
  return {
    id: row.id,
    revisionNumber: row.revisionNumber,
    status: row.status,
    sourceRequest: toRequestRef(row.sourceRequest),
    courseDescription: row.courseDescription,
    englishDescription: row.englishDescription,
    objectives: row.objectives,
    studentDuties: row.studentDuties ?? null,
    teachingMethods: row.teachingMethods,
    assessmentMethods: row.assessmentMethods,
    primaryReferences: row.primaryReferences ?? null,
    references: row.references,
    academicEthics: row.academicEthics ?? null,
    otherContent: row.otherContent ?? null,
    timeAllocation:
      (row.timeAllocation as SyllabusTimeAllocationDto | null) ?? null,
    approvalSigners:
      (row.approvalSigners as SyllabusApprovalSignersDto | null) ?? null,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    effectiveSemester: row.effectiveSemester
      ? toSemesterDto(row.effectiveSemester)
      : null,
    documentNumber: row.documentNumber ?? null,
    signedDate: row.signedDate ? toIsoDay(row.signedDate) : null,
    updatedAt: row.updatedAt.toISOString(),
    weeklyContents: row.weeklyContents.map(toWeeklyContentDto),
    clos: row.clos.map(toCloDto),
    gradingFormula: toGradeFormulaDto(row),
    attachments: row.attachments.map((attachment) =>
      toAttachmentDto(attachment, canDeleteFrom(attachment.uploadedBy.id)),
    ),
  };
}
