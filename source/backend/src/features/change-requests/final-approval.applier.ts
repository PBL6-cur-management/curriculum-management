import { Injectable } from '@nestjs/common';
import {
  ChangeRequestType,
  CourseRelationType,
  ProgramVersionStatus,
  type ChangeRequest,
  type Prisma,
  type ProgramVersion,
} from '../../generated/prisma/client.js';
import {
  AUTHORED_OPERATION,
  OPERATIONS_BY_TYPE,
  type AuthoredPayload,
} from '../../shared/change-requests/authored-item.types.js';
import { newestReleasedVersion } from '../../shared/change-requests/released-base.js';
import {
  WORKSPACE_KIND,
  workspaceKindFor,
} from '../../shared/change-requests/request-kinds.js';
import { applyApprovedCourseField } from '../../shared/courses/course.writer.js';
import {
  createRelation,
  removeRelation,
  updateRelationMinScore,
} from '../../shared/courses/course-relation.writer.js';
import { ConsistencyChecker } from '../../shared/curriculum/consistency-checker.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { VersionContentCopier } from '../../shared/programs/version-content.copier.js';
import { versionCopyFields } from '../../shared/programs/version-fields.js';
import {
  newestVersionsContainingCourse,
  type TargetVersion,
} from '../../shared/releases/fan-out-targets.js';
import {
  lockCourses,
  lockPrograms,
} from '../../shared/releases/release-locks.js';
import { syncActiveProgramMajor } from '../../shared/releases/version.activator.js';
import { RELEASE_ERRORS } from '../../shared/releases/release.errors.js';
import {
  assertCohortsExist,
  type StartedSemester,
} from '../../shared/releases/semester-start.js';
import { SyllabusPublisher } from '../../shared/releases/syllabus.publisher.js';
import {
  repointCourseLinks,
  VersionPublisher,
} from '../../shared/releases/version.publisher.js';
import {
  bumpForRequest,
  nextReleaseNumber,
  VERSION_BUMP,
  type VersionBump,
} from '../../shared/releases/version-number.js';
import { fromIsoDay } from '../../shared/time/today.js';
import {
  approvalScope,
  impactRevision,
  readActiveAssignmentsForImpact,
} from './final-approval-scope.js';
import { SUBMISSION_ERRORS } from './change-request-feature.errors.js';
import type { FinalApproveDto } from './final-approval.dto.js';

export interface ApplyContext {
  dto: FinalApproveDto;
  semester: StartedSemester;
  actorId: string;
  now: Date;
  today: Date;
}

// DX-10 / US-075: the request's content becomes versions (or catalog changes) inside the approval's transaction.
// Anything that throws rolls the whole approval back and the request stays at level 3.
@Injectable()
export class FinalApprovalApplier {
  constructor(
    private readonly consistency: ConsistencyChecker,
    private readonly publisher: VersionPublisher,
    private readonly syllabi: SyllabusPublisher,
    private readonly copier: VersionContentCopier,
  ) {}

  async apply(
    tx: Prisma.TransactionClient,
    request: ChangeRequest,
    context: ApplyContext,
  ): Promise<ProgramVersion[]> {
    await assertCohortsExist(tx, context.dto.cohortIds ?? []);
    const kind = workspaceKindFor(request.requestType, request.targetType);
    if (kind === WORKSPACE_KIND.PROGRAM_VERSION) {
      return [await this.promoteProgramCopy(tx, request, context)];
    }
    if (kind === WORKSPACE_KIND.SYLLABUS) {
      return this.publishSyllabus(tx, request, context);
    }
    if (
      request.requestType === ChangeRequestType.COURSE_RELATION &&
      request.courseId
    ) {
      return this.applyCourseRelation(tx, request, context);
    }
    if (context.dto.cohortIds?.length) {
      throw new AppException(RELEASE_ERRORS.COHORTS_NOT_ALLOWED);
    }
    await this.applyAuthoredItems(tx, request);
    return [];
  }

  // CURRICULUM, PROGRAM_INFO and program-level OUTCOME: the working copy is the next version of its program.
  private async promoteProgramCopy(
    tx: Prisma.TransactionClient,
    request: ChangeRequest,
    context: ApplyContext,
  ): Promise<ProgramVersion> {
    const copy = await tx.programVersion.findUniqueOrThrow({
      where: { sourceRequestId: request.id },
    });
    await lockPrograms(tx, [copy.programId]);
    const base = await newestReleasedVersion(tx, copy.programId);
    if (!base) throw new AppException(RELEASE_ERRORS.ITEM_APPLY_FAILED);
    // A competing approval may have committed while we waited for the graph and program locks.
    if (copy.baseVersionId !== base.id) {
      throw new AppException(SUBMISSION_ERRORS.STALE_BASE);
    }
    if (context.dto.expectedImpactRevision !== undefined) {
      const activeAssignments = await readActiveAssignmentsForImpact(tx, [
        copy.programId,
      ]);
      const currentRevision = impactRevision(
        request,
        [{ id: base.id, programId: copy.programId }],
        activeAssignments,
      );
      if (context.dto.expectedImpactRevision !== currentRevision) {
        throw new AppException(RELEASE_ERRORS.APPROVAL_PREVIEW_CHANGED);
      }
    }
    await assertNotBeforeBase(tx, base, context.semester);
    await verifyReplacements(tx, context, [copy.programId]);
    return this.promote(
      tx,
      request,
      copy.id,
      base,
      bumpForRequest(request),
      context,
    );
  }

  // SYLLABUS_CONTENT, GRADING_FORMULA and course-level OUTCOME: the copy is published as the next revision FIRST,
  // then every program holding the course gets a new minor version pinned to it.
  // Strictly All-or-Nothing: if any affected program fails validation or promotion, the error propagates with
  // the failing program's code so the entire approval transaction rolls back completely.
  private async publishSyllabus(
    tx: Prisma.TransactionClient,
    request: ChangeRequest,
    context: ApplyContext,
  ): Promise<ProgramVersion[]> {
    const courseId = request.courseId!;
    const copy = await tx.syllabus.findUniqueOrThrow({
      where: { sourceRequestId: request.id },
    });
    // Programs first, then the course: the order a release of one of those programs takes its locks in.
    const known = await newestVersionsContainingCourse(tx, courseId);
    await lockPrograms(
      tx,
      known.map((target) => target.programId),
    );
    await lockCourses(tx, [courseId]);
    const targets = await newestVersionsContainingCourse(tx, courseId);
    if (targets.length === 0 && context.dto.cohortIds?.length)
      throw new AppException(RELEASE_ERRORS.COHORTS_NOT_ALLOWED);
    const scope = await approvalScope(tx, request, targets);
    if (scope.unreviewedProgramCodes.length) {
      throw new AppException(
        RELEASE_ERRORS.APPROVAL_SCOPE_CHANGED,
        scope.unreviewedProgramCodes.map((code) => ({
          field: code,
          constraints: ['APPROVAL_REQUIRED'],
        })),
      );
    }
    if (
      impactRevision(request, targets) !== impactRevision(request, known) ||
      (context.dto.expectedImpactRevision !== undefined &&
        context.dto.expectedImpactRevision !== scope.impactRevision)
    ) {
      throw new AppException(RELEASE_ERRORS.APPROVAL_PREVIEW_CHANGED);
    }
    await verifyReplacements(
      tx,
      context,
      targets.map((target) => target.programId),
    );
    const { revision } = await this.syllabi.publishFromRequest(
      tx,
      copy.id,
      request.id,
      context.now,
      {
        effectiveSemesterId: context.semester.id,
        documentNumber: context.dto.decisionNumber ?? null,
        signedDate: fromIsoDay(context.dto.signedDate),
      },
      context.semester.startDate,
      context.today,
    );
    const requestedCohortIds = context.dto.cohortIds ?? [];
    const activeProgramsByCohort = new Map<string, Set<string>>();
    if (requestedCohortIds.length > 0 && targets.length > 0) {
      const existingLinks = await tx.cohortVersion.findMany({
        where: {
          cohortId: { in: [...requestedCohortIds] },
          fromSemester: { startDate: { lte: context.semester.startDate } },
          programVersion: {
            programId: { in: targets.map((target) => target.programId) },
          },
          disabledAt: null,
        },
        select: {
          cohortId: true,
          programVersion: { select: { programId: true } },
        },
      });
      for (const link of existingLinks) {
        const set =
          activeProgramsByCohort.get(link.cohortId) ?? new Set<string>();
        set.add(link.programVersion.programId);
        activeProgramsByCohort.set(link.cohortId, set);
      }
    }
    const released: ProgramVersion[] = [];
    for (const target of targets) {
      try {
        await assertNotBeforeBase(tx, target, context.semester);
        const shell = await tx.programVersion.create({
          data: {
            programId: target.programId,
            status: ProgramVersionStatus.DRAFT,
            // This shell belongs to the request, not to the director's independent draft.
            // Promotion clears the unique link before we start the next program.
            sourceRequestId: request.id,
            baseVersionId: target.id,
            ...versionCopyFields(target),
          },
          select: { id: true },
        });
        await this.copier.copy(tx, target.id, shell.id);
        const pinned = await tx.curriculumItem.updateMany({
          where: { versionId: shell.id, courseId },
          data: { syllabusId: revision.id },
        });
        if (pinned.count !== target._count.curriculumItems) {
          throw new AppException(RELEASE_ERRORS.ITEM_APPLY_FAILED);
        }
        await repointCourseLinks(tx, shell.id, courseId, revision.id);
        const targetCohortIds = requestedCohortIds.filter((cohortId) =>
          activeProgramsByCohort.get(cohortId)?.has(target.programId),
        );
        released.push(
          await this.promote(
            tx,
            request,
            shell.id,
            target,
            VERSION_BUMP.MINOR,
            context,
            targetCohortIds,
          ),
        );
      } catch (error) {
        if (!(error instanceof AppException)) {
          throw error;
        }
        const programCode = target.program?.programCode ?? target.programId;
        const details = error.details?.length
          ? error.details.map((detail) => ({
              field: `${programCode}:${detail.field}`,
              constraints: detail.constraints,
            }))
          : [{ field: 'programCode', constraints: [programCode] }];
        throw new AppException(
          {
            status: error.getStatus(),
            code: error.code,
            message: `CTĐT ${programCode}: ${error.message}`,
          },
          details,
        );
      }
    }
    return released;
  }

  private async promote(
    tx: Prisma.TransactionClient,
    request: ChangeRequest,
    versionId: string,
    base: ProgramVersion,
    bump: VersionBump,
    context: ApplyContext,
    cohortIdsOverride?: readonly string[],
  ): Promise<ProgramVersion> {
    const numbers = await tx.programVersion.findMany({
      where: { programId: base.programId, versionNumber: { not: null } },
      select: { versionNumber: true },
    });
    const isFanOut =
      workspaceKindFor(request.requestType, request.targetType) ===
        WORKSPACE_KIND.SYLLABUS ||
      request.requestType === ChangeRequestType.COURSE_RELATION;
    await this.consistency.assertPasses(versionId, tx);
    const promoted = await this.publisher.promote(tx, {
      versionId,
      programId: base.programId,
      versionNumber: nextReleaseNumber(
        base.versionNumber!,
        numbers.map((row) => row.versionNumber),
        bump,
      ),
      decisionNumber: context.dto.decisionNumber ?? null,
      signedDate: fromIsoDay(context.dto.signedDate),
      effectiveSemesterId: context.semester.id,
      effectiveAcademicYear: context.semester.academicYear,
      effectiveStart: context.semester.startDate,
      publisherId: context.actorId,
      now: context.now,
      today: context.today,
      previousVersionId: base.id,
      originRequestId: request.id,
      preserveSnapshots: isFanOut,
      cohortIds: cohortIdsOverride ?? context.dto.cohortIds ?? [],
      replaceSameSemesterAssignments: Boolean(
        context.dto.replaceSameSemesterAssignments,
      ),
    });
    await syncActiveProgramMajor(tx, promoted, request.requestType);
    return promoted;
  }

  // COURSE_RELATION: applies catalog changes AND fans out a new minor version to every active program using the
  // affected course(s), syncing updated course name, credits, and requisites onto each new version's curriculum items.
  private async applyCourseRelation(
    tx: Prisma.TransactionClient,
    request: ChangeRequest,
    context: ApplyContext,
  ): Promise<ProgramVersion[]> {
    const courseId = request.courseId!;
    const items = await tx.changeItem.findMany({
      where: { changeRequestId: request.id },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    const payloads = items.map(
      (item) => item.newValue as unknown as AuthoredPayload,
    );
    const changedName = payloads.some(
      (p) =>
        p.operation === AUTHORED_OPERATION.SET_COURSE_FIELD &&
        p.field === 'courseName',
    );
    const changedCredits = payloads.some(
      (p) =>
        p.operation === AUTHORED_OPERATION.SET_COURSE_FIELD &&
        p.field === 'credits',
    );
    const existingRelationIds = payloads.flatMap((p) =>
      p.operation === AUTHORED_OPERATION.UPDATE_RELATION ||
      p.operation === AUTHORED_OPERATION.REMOVE_RELATION
        ? [p.relationId]
        : [],
    );
    const existingRelations =
      existingRelationIds.length > 0 && tx.courseRelation?.findMany
        ? await tx.courseRelation.findMany({
            where: { id: { in: existingRelationIds } },
            select: {
              id: true,
              sourceCourseId: true,
              targetCourseId: true,
              relationType: true,
            },
          })
        : [];
    const relationById = new Map(existingRelations.map((r) => [r.id, r]));
    const courseIds = new Set<string>([courseId]);
    for (const p of payloads) {
      if (p.operation === AUTHORED_OPERATION.ADD_RELATION) {
        courseIds.add(p.targetCourseId);
      } else if (
        p.operation === AUTHORED_OPERATION.UPDATE_RELATION ||
        p.operation === AUTHORED_OPERATION.REMOVE_RELATION
      ) {
        const rel = relationById.get(p.relationId);
        if (rel) courseIds.add(rel.targetCourseId);
      }
    }
    const readTargets = async (): Promise<TargetVersion[]> => {
      const byProgram = new Map<string, TargetVersion>();
      for (const id of courseIds) {
        for (const row of await newestVersionsContainingCourse(tx, id)) {
          if (!byProgram.has(row.programId)) byProgram.set(row.programId, row);
        }
      }
      return [...byProgram.values()].sort((a, b) =>
        a.programId < b.programId ? -1 : 1,
      );
    };
    const known = await readTargets();
    await lockPrograms(
      tx,
      known.map((target) => target.programId),
    );
    await lockCourses(tx, [...courseIds]);
    const targets = await readTargets();
    if (targets.length === 0 && context.dto.cohortIds?.length) {
      throw new AppException(RELEASE_ERRORS.COHORTS_NOT_ALLOWED);
    }
    if (targets.length > 0) {
      const scope = await approvalScope(tx, request, targets);
      if (scope.unreviewedProgramCodes.length) {
        throw new AppException(
          RELEASE_ERRORS.APPROVAL_SCOPE_CHANGED,
          scope.unreviewedProgramCodes.map((code) => ({
            field: code,
            constraints: ['APPROVAL_REQUIRED'],
          })),
        );
      }
      if (
        impactRevision(request, targets) !== impactRevision(request, known) ||
        (context.dto.expectedImpactRevision !== undefined &&
          context.dto.expectedImpactRevision !== scope.impactRevision)
      ) {
        throw new AppException(RELEASE_ERRORS.APPROVAL_PREVIEW_CHANGED);
      }
      await verifyReplacements(
        tx,
        context,
        targets.map((target) => target.programId),
      );
    }
    await this.applyAuthoredItems(tx, request);
    if (targets.length === 0) return [];

    const updatedCourse =
      (changedName || changedCredits) && tx.course?.findUnique
        ? await tx.course.findUnique({
            where: { id: courseId },
            select: { courseName: true, credits: true },
          })
        : null;
    const requestedCohortIds = context.dto.cohortIds ?? [];
    const activeProgramsByCohort = new Map<string, Set<string>>();
    if (requestedCohortIds.length > 0 && tx.cohortVersion?.findMany) {
      const existingLinks = await tx.cohortVersion.findMany({
        where: {
          cohortId: { in: [...requestedCohortIds] },
          fromSemester: { startDate: { lte: context.semester.startDate } },
          programVersion: {
            programId: { in: targets.map((target) => target.programId) },
          },
          disabledAt: null,
        },
        select: {
          cohortId: true,
          programVersion: { select: { programId: true } },
        },
      });
      for (const link of existingLinks) {
        const set =
          activeProgramsByCohort.get(link.cohortId) ?? new Set<string>();
        set.add(link.programVersion.programId);
        activeProgramsByCohort.set(link.cohortId, set);
      }
    }
    const CURRICULUM_REQ_TYPES = new Set<string>([
      CourseRelationType.PRIOR,
      CourseRelationType.PREREQUISITE,
      CourseRelationType.COREQUISITE,
    ]);
    const released: ProgramVersion[] = [];
    for (const target of targets) {
      try {
        await assertNotBeforeBase(tx, target, context.semester);
        const shell = await tx.programVersion.create({
          data: {
            programId: target.programId,
            status: ProgramVersionStatus.DRAFT,
            sourceRequestId: request.id,
            baseVersionId: target.id,
            ...versionCopyFields(target),
          },
          select: { id: true },
        });
        await this.copier.copy(tx, target.id, shell.id);
        if (updatedCourse && (changedName || changedCredits)) {
          await tx.curriculumItem.updateMany({
            where: { versionId: shell.id, courseId },
            data: {
              ...(changedName
                ? { courseNameSnapshot: updatedCourse.courseName }
                : {}),
              ...(changedCredits
                ? { creditsSnapshot: updatedCourse.credits }
                : {}),
            },
          });
        }
        if (tx.curriculumRequisite) {
          for (const p of payloads) {
            if (
              p.operation === AUTHORED_OPERATION.REMOVE_RELATION &&
              relationById.has(p.relationId)
            ) {
              const rel = relationById.get(p.relationId)!;
              if (!CURRICULUM_REQ_TYPES.has(rel.relationType)) continue;
              const targetItems = await tx.curriculumItem.findMany({
                where: { versionId: shell.id, courseId: rel.targetCourseId },
                select: { id: true },
              });
              if (targetItems.length > 0) {
                await tx.curriculumRequisite.deleteMany({
                  where: {
                    itemId: { in: targetItems.map((row) => row.id) },
                    sourceCourseId: rel.sourceCourseId,
                    relationType: rel.relationType,
                  },
                });
              }
            } else if (
              p.operation === AUTHORED_OPERATION.UPDATE_RELATION &&
              relationById.has(p.relationId)
            ) {
              const rel = relationById.get(p.relationId)!;
              if (!CURRICULUM_REQ_TYPES.has(rel.relationType)) continue;
              const targetItems = await tx.curriculumItem.findMany({
                where: { versionId: shell.id, courseId: rel.targetCourseId },
                select: { id: true },
              });
              if (targetItems.length > 0) {
                await tx.curriculumRequisite.updateMany({
                  where: {
                    itemId: { in: targetItems.map((row) => row.id) },
                    sourceCourseId: rel.sourceCourseId,
                    relationType: rel.relationType,
                  },
                  data: { minScore: p.minScore ?? null },
                });
              }
            } else if (
              p.operation === AUTHORED_OPERATION.ADD_RELATION &&
              CURRICULUM_REQ_TYPES.has(p.relationType)
            ) {
              const targetItems = await tx.curriculumItem.findMany({
                where: { versionId: shell.id, courseId: p.targetCourseId },
                select: { id: true },
              });
              for (const targetItem of targetItems) {
                await tx.curriculumRequisite.upsert({
                  where: {
                    itemId_sourceCourseId_relationType: {
                      itemId: targetItem.id,
                      sourceCourseId: p.sourceCourseId,
                      relationType: p.relationType as CourseRelationType,
                    },
                  },
                  create: {
                    itemId: targetItem.id,
                    sourceCourseId: p.sourceCourseId,
                    relationType: p.relationType as CourseRelationType,
                    minScore: p.minScore ?? null,
                  },
                  update: { minScore: p.minScore ?? null },
                });
              }
            }
          }
        }
        const targetCohortIds = requestedCohortIds.filter((cohortId) =>
          activeProgramsByCohort.get(cohortId)?.has(target.programId),
        );
        released.push(
          await this.promote(
            tx,
            request,
            shell.id,
            target,
            VERSION_BUMP.MINOR,
            context,
            targetCohortIds,
          ),
        );
      } catch (error) {
        if (!(error instanceof AppException)) {
          throw error;
        }
        const programCode = target.program?.programCode ?? target.programId;
        const details = error.details?.length
          ? error.details.map((detail) => ({
              field: `${programCode}:${detail.field}`,
              constraints: detail.constraints,
            }))
          : [{ field: 'programCode', constraints: [programCode] }];
        throw new AppException(
          {
            status: error.getStatus(),
            code: error.code,
            message: `CTĐT ${programCode}: ${error.message}`,
          },
          details,
        );
      }
    }
    return released;
  }

  // COURSE_RELATION: each authored item runs through the writer that owns the rule, in authored order.
  // A refusal names the item and rolls everything back.
  private async applyAuthoredItems(
    tx: Prisma.TransactionClient,
    request: ChangeRequest,
  ): Promise<void> {
    const allowed = OPERATIONS_BY_TYPE[request.requestType] ?? [];
    const items = await tx.changeItem.findMany({
      where: { changeRequestId: request.id },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    for (const item of items) {
      const payload = item.newValue as unknown as AuthoredPayload;
      try {
        if (!allowed.includes(payload.operation)) {
          throw new AppException(RELEASE_ERRORS.ITEM_APPLY_FAILED);
        }
        await this.applyOne(tx, request, payload);
      } catch (error) {
        if (!(error instanceof AppException)) throw error;
        throw new AppException(RELEASE_ERRORS.ITEM_APPLY_FAILED, [
          { field: item.label, constraints: [error.code] },
        ]);
      }
    }
  }

  private async applyOne(
    tx: Prisma.TransactionClient,
    request: ChangeRequest,
    payload: AuthoredPayload,
  ): Promise<void> {
    switch (payload.operation) {
      case AUTHORED_OPERATION.SET_COURSE_FIELD:
        await applyApprovedCourseField(
          tx,
          request.courseId!,
          payload.field,
          payload.value,
        );
        return;
      case AUTHORED_OPERATION.ADD_RELATION:
        await createRelation(tx, payload);
        return;
      case AUTHORED_OPERATION.UPDATE_RELATION:
        await updateRelationMinScore(tx, payload.relationId, payload.minScore);
        return;
      case AUTHORED_OPERATION.REMOVE_RELATION:
        await removeRelation(tx, payload.relationId);
        return;
      default:
        throw new AppException(RELEASE_ERRORS.ITEM_APPLY_FAILED);
    }
  }
}

// A version never takes effect before the one it builds on (a Pending base would otherwise overwrite it on activation).
async function assertNotBeforeBase(
  tx: Prisma.TransactionClient,
  base: { effectiveSemesterId: string | null },
  semester: StartedSemester,
): Promise<void> {
  if (!base.effectiveSemesterId) return;
  const baseSemester = await tx.semester.findUnique({
    where: { id: base.effectiveSemesterId },
    select: { startDate: true },
  });
  if (baseSemester?.startDate && baseSemester.startDate > semester.startDate) {
    throw new AppException(RELEASE_ERRORS.EFFECTIVE_BEFORE_BASE);
  }
}

// Compare once across the entire fan-out, after all program locks, before disabling the first row.
// A same-day conflict is itself an active enrollment at the effective date.
async function verifyReplacements(
  tx: Prisma.TransactionClient,
  { dto, semester }: ApplyContext,
  programIds: string[],
) {
  if (!dto.replaceSameSemesterAssignments || !tx.cohortVersion) return;
  const expected = dto.expectedReplacedAssignmentIds;
  const rows = await tx.cohortVersion.findMany({
    where: {
      disabledAt: null,
      cohortId: { in: dto.cohortIds ?? [] },
      programVersion: { programId: { in: programIds } },
      OR: [
        { fromSemesterId: semester.id },
        { fromSemester: { startDate: semester.startDate } },
      ],
    },
    select: { id: true },
  });
  if (!expected) {
    if (rows.length > 0) {
      throw new AppException(RELEASE_ERRORS.APPROVAL_PREVIEW_CHANGED);
    }
    return;
  }
  const ids = new Set(expected);
  if (rows.length !== ids.size || rows.some((row) => !ids.has(row.id)))
    throw new AppException(RELEASE_ERRORS.APPROVAL_PREVIEW_CHANGED);
}
