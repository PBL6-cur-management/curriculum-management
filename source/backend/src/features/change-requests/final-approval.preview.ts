import {
  approvalScope,
  impactRevision,
  readActiveAssignmentsForImpact,
} from './final-approval-scope.js';
import { toIsoDay } from '../../shared/time/today.js';
import { Injectable } from '@nestjs/common';
import {
  ChangeRequestType,
  type ChangeRequest,
} from '../../generated/prisma/client.js';
import {
  AUTHORED_OPERATION,
  type AuthoredPayload,
} from '../../shared/change-requests/authored-item.types.js';
import { gradingRequest } from './grading-changes.js';
import { newestReleasedVersion } from '../../shared/change-requests/released-base.js';
import {
  WORKSPACE_KIND,
  workspaceKindFor,
} from '../../shared/change-requests/request-kinds.js';
import { StaleChecker } from '../../shared/change-requests/stale-checker.js';
import { ConsistencyChecker } from '../../shared/curriculum/consistency-checker.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { newestVersionsContainingCourse } from '../../shared/releases/fan-out-targets.js';
import {
  collectSyllabusIssues,
  PUBLISHABLE_SYLLABUS_SELECT,
  syllabusPublishIssues,
} from '../../shared/releases/syllabus-release-issues.js';
import { countDroppedLinks } from '../../shared/releases/version.publisher.js';
import {
  bumpForRequest,
  nextReleaseNumber,
  VERSION_BUMP,
  type VersionBump,
} from '../../shared/releases/version-number.js';
import {
  toCohortDto,
  toSemesterDto,
} from '../../shared/releases/semester.dto.js';
import type {
  FinalApprovalProgramDto,
  FinalApprovalPreviewDto,
} from './final-approval.dto.js';

// What the academic office is shown before it decides. Advisory: the approval repeats every check in its transaction.
@Injectable()
export class FinalApprovalPreviewReader {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stale: StaleChecker,
    private readonly consistency: ConsistencyChecker,
  ) {}

  async read(request: ChangeRequest): Promise<FinalApprovalPreviewDto> {
    const workspace = workspaceKindFor(request.requestType, request.targetType);
    const supportsCohorts =
      Boolean(workspace) ||
      request.requestType === ChangeRequestType.COURSE_RELATION;
    const [proposedSemester, proposedCohorts] = await Promise.all([
      request.effectiveSemesterId
        ? this.prisma.semester.findUnique({
            where: { id: request.effectiveSemesterId },
          })
        : Promise.resolve(null),
      supportsCohorts && this.prisma.changeRequestCohort
        ? this.prisma.changeRequestCohort.findMany({
            where: { changeRequestId: request.id },
            include: { cohort: true },
            orderBy: { cohort: { intakeYear: 'desc' } },
          })
        : Promise.resolve([]),
    ]);
    const grading = await gradingRequest(this.prisma, request);
    const base = {
      requestId: request.id,
      requestCode: request.requestCode,
      requestType: request.requestType,
      stale: await this.stale.isStale(this.prisma, request),
      hasGradingChanges: grading,
      canAllowPastSemester: !grading,
      effectiveSemester: proposedSemester
        ? toSemesterDto(proposedSemester)
        : null,
      targetCohorts: proposedCohorts.map((row) => toCohortDto(row.cohort)),
    };
    if (workspace === WORKSPACE_KIND.PROGRAM_VERSION) {
      const affected = await this.programCopy(
        request,
        proposedSemester?.startDate,
      );
      const activeAssignments = await readActiveAssignmentsForImpact(
        this.prisma,
        affected.map((row) => row.programId),
      );
      const revision = impactRevision(
        request,
        affected.map((row) => ({
          id: row.baseVersionId,
          programId: row.programId,
        })),
        activeAssignments,
      );
      return {
        ...base,
        kind: 'PROGRAM_VERSION',
        ...(await this.calendar(affected, false)),
        impactRevision: revision,
        affectedPrograms: affected,
        copyIssues: [],
        authoredLabels: [],
        canAssignCohorts: affected.length >= 1,
      };
    }
    if (workspace === WORKSPACE_KIND.SYLLABUS) {
      const { affected, copyIssues, scope } = await this.syllabusCopy(request);
      return {
        ...base,
        kind: 'SYLLABUS',
        ...(await this.calendar(affected, true, proposedSemester?.startDate)),
        ...scope,
        affectedPrograms: affected,
        copyIssues,
        authoredLabels: [],
        canAssignCohorts: affected.length >= 1,
      };
    }
    const items = await this.prisma.changeItem.findMany({
      where: { changeRequestId: request.id },
      select: { label: true, newValue: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    if (
      request.requestType === ChangeRequestType.COURSE_RELATION &&
      request.courseId
    ) {
      const { affected, scope } = await this.courseRelationTargets(
        request,
        items.map((item) => item.newValue as unknown as AuthoredPayload),
      );
      return {
        ...base,
        kind: 'AUTHORED',
        ...(await this.calendar(affected, true, proposedSemester?.startDate)),
        ...scope,
        affectedPrograms: affected,
        copyIssues: [],
        authoredLabels: items.map((item) => item.label),
        canAssignCohorts: affected.length >= 1,
      };
    }
    return {
      ...base,
      kind: 'AUTHORED',
      affectedPrograms: [],
      copyIssues: [],
      authoredLabels: items.map((item) => item.label),
      canAssignCohorts: false,
    };
  }

  private async calendar(
    affected: FinalApprovalProgramDto[],
    includeCohortLinks: boolean,
    effectiveStart?: Date | null,
  ) {
    if (!affected.length) return {};
    const codes = new Map(
      affected.map((row) => [row.programId, row.programCode]),
    );
    const bases = await this.prisma.programVersion.findMany({
      where: { id: { in: affected.map((p) => p.baseVersionId) } },
      select: { effectiveSemester: { select: { startDate: true } } },
    });
    const earliestStartDate = bases
      .flatMap((b) =>
        b.effectiveSemester?.startDate
          ? [toIsoDay(b.effectiveSemester.startDate)]
          : [],
      )
      .sort()
      .at(-1);
    const [assignments, allAssignedCohorts] = await Promise.all([
      this.prisma.cohortVersion.findMany({
        where: {
          disabledAt: null,
          programVersion: { programId: { in: [...codes.keys()] } },
          fromSemester: { startDate: { not: null } },
        },
        select: {
          id: true,
          fromSemesterId: true,
          cohortId: true,
          statusRevision: true,
          programVersion: { select: { programId: true } },
          fromSemester: { select: { startDate: true } },
        },
        orderBy: { id: 'asc' },
      }),
      includeCohortLinks
        ? this.prisma.cohortVersion.findMany({
            where: {
              disabledAt: null,
              ...(effectiveStart
                ? { fromSemester: { startDate: { lte: effectiveStart } } }
                : {}),
            },
            distinct: ['cohortId'],
            select: { cohortId: true },
          })
        : Promise.resolve([]),
    ]);
    const assignmentStarts = assignments.map((row) => ({
      assignmentId: row.id,
      fromSemesterId: row.fromSemesterId,
      programId: row.programVersion.programId,
      programCode: codes.get(row.programVersion.programId)!,
      cohortId: row.cohortId,
      startDate: toIsoDay(row.fromSemester.startDate!),
      statusRevision: row.statusRevision,
    }));
    if (!includeCohortLinks) {
      return { assignmentStarts, earliestStartDate };
    }
    const enrolledSet = new Set<string>();
    const enrolledProgramCohorts: { programId: string; cohortId: string }[] =
      [];
    for (const row of assignments) {
      if (
        effectiveStart &&
        (!row.fromSemester.startDate ||
          row.fromSemester.startDate > effectiveStart)
      )
        continue;
      const key = `${row.programVersion.programId}:${row.cohortId}`;
      if (enrolledSet.has(key)) continue;
      enrolledSet.add(key);
      enrolledProgramCohorts.push({
        programId: row.programVersion.programId,
        cohortId: row.cohortId,
      });
    }
    const assignedCohortIds = [
      ...new Set(allAssignedCohorts.map((row) => row.cohortId)),
    ];
    return {
      assignmentStarts,
      earliestStartDate,
      enrolledProgramCohorts,
      assignedCohortIds,
    };
  }

  private async programCopy(
    request: ChangeRequest,
    effectiveStart?: Date | null,
  ): Promise<FinalApprovalProgramDto[]> {
    const copy = await this.prisma.programVersion.findUniqueOrThrow({
      where: { sourceRequestId: request.id },
      include: { program: { select: { programCode: true } } },
    });
    const base = await newestReleasedVersion(this.prisma, copy.programId);
    const { issues } = await this.consistency.check(copy.id);
    return [
      {
        programId: copy.programId,
        programCode: copy.program.programCode,
        baseVersionId: base?.id ?? copy.baseVersionId ?? copy.id,
        baseVersionNumber: base?.versionNumber ?? null,
        nextVersionNumber: await this.nextNumber(
          copy.programId,
          base?.versionNumber ?? null,
          bumpForRequest(request),
        ),
        consistencyIssues: issues,
        syllabusIssues: await collectSyllabusIssues(
          this.prisma,
          copy.id,
          effectiveStart,
        ),
        droppedCloLinks: 0,
      },
    ];
  }

  private async courseRelationTargets(
    request: ChangeRequest,
    payloads: readonly AuthoredPayload[],
  ) {
    const courseIds = new Set<string>([request.courseId!]);
    const existingRelationIds = payloads.flatMap((p) =>
      p &&
      (p.operation === AUTHORED_OPERATION.UPDATE_RELATION ||
        p.operation === AUTHORED_OPERATION.REMOVE_RELATION)
        ? [p.relationId]
        : [],
    );
    if (existingRelationIds.length > 0 && this.prisma.courseRelation?.findMany) {
      const existing = await this.prisma.courseRelation.findMany({
        where: { id: { in: existingRelationIds } },
        select: { targetCourseId: true },
      });
      for (const rel of existing) courseIds.add(rel.targetCourseId);
    }
    for (const p of payloads) {
      if (p?.operation === AUTHORED_OPERATION.ADD_RELATION) {
        courseIds.add(p.targetCourseId);
      }
    }
    const byProgram = new Map<
      string,
      Awaited<ReturnType<typeof newestVersionsContainingCourse>>[number]
    >();
    for (const id of courseIds) {
      for (const row of await newestVersionsContainingCourse(this.prisma, id)) {
        if (!byProgram.has(row.programId)) byProgram.set(row.programId, row);
      }
    }
    const targets = [...byProgram.values()].sort((a, b) =>
      a.programId < b.programId ? -1 : 1,
    );
    const affected: FinalApprovalProgramDto[] = [];
    for (const target of targets) {
      const { issues } = await this.consistency.check(target.id);
      affected.push({
        programId: target.programId,
        programCode: target.program.programCode,
        baseVersionId: target.id,
        baseVersionNumber: target.versionNumber,
        nextVersionNumber: await this.nextNumber(
          target.programId,
          target.versionNumber,
          VERSION_BUMP.MINOR,
        ),
        consistencyIssues: issues,
        syllabusIssues: [],
        droppedCloLinks: 0,
      });
    }
    return {
      affected,
      scope: await approvalScope(this.prisma, request, targets),
    };
  }

  private async syllabusCopy(request: ChangeRequest) {
    const courseId = request.courseId!;
    const copy = await this.prisma.syllabus.findUniqueOrThrow({
      where: { sourceRequestId: request.id },
      select: PUBLISHABLE_SYLLABUS_SELECT,
    });
    const targets = await newestVersionsContainingCourse(this.prisma, courseId);
    const affected: FinalApprovalProgramDto[] = [];
    for (const target of targets) {
      const { issues } = await this.consistency.check(target.id);
      affected.push({
        programId: target.programId,
        programCode: target.program.programCode,
        baseVersionId: target.id,
        baseVersionNumber: target.versionNumber,
        nextVersionNumber: await this.nextNumber(
          target.programId,
          target.versionNumber,
          VERSION_BUMP.MINOR,
        ),
        consistencyIssues: issues,
        syllabusIssues: [],
        droppedCloLinks: await countDroppedLinks(
          this.prisma,
          target.id,
          courseId,
          copy.id,
        ),
      });
    }
    return {
      affected,
      copyIssues: syllabusPublishIssues(copy),
      scope: await approvalScope(this.prisma, request, targets),
    };
  }

  private async nextNumber(
    programId: string,
    baseNumber: string | null,
    bump: VersionBump,
  ): Promise<string> {
    if (!baseNumber) return '';
    const held = await this.prisma.programVersion.findMany({
      where: { programId, versionNumber: { not: null } },
      select: { versionNumber: true },
    });
    return nextReleaseNumber(
      baseNumber,
      held.map((row) => row.versionNumber),
      bump,
    );
  }
}
