import { Injectable } from '@nestjs/common';
import {
  ChangeRequestStatus,
  ChangeRequestType,
  ProgramVersionStatus,
  type Prisma,
  type ProgramVersion,
} from '../../generated/prisma/client.js';
import { ApprovalRecorder } from '../change-requests/approval-recorder.js';
import { APPROVAL_ERRORS } from '../change-requests/approval.errors.js';
import { RequestNotifier } from '../change-requests/request-notifier.js';
import { AppException } from '../exception/app.exception.js';
import { toIsoDay, todayDate } from '../time/today.js';
import {
  lockPrograms,
  lockSemester,
  lockCourses,
  lockSemesters,
} from './release-locks.js';
import { compareHeldVersionsDesc } from './version-number.js';
import { type SortableProgramVersion } from './version-sort.js';

type Edition = SortableProgramVersion & { correctionOfId: string | null };

// For simultaneous releases, a correction occupies its original edition's
// place in the chain, even if its minor number was allocated after a successor.
function originalEdition(row: Edition, history: Map<string, Edition>): Edition {
  const visited = new Set<string>();
  while (row.correctionOfId && !visited.has(row.id)) {
    visited.add(row.id);
    const original = history.get(row.correctionOfId);
    if (!original) break;
    row = original;
  }
  return row;
}

async function superseded(
  tx: Prisma.TransactionClient,
  pending: Edition & { programId: string },
  start: Date,
): Promise<boolean> {
  const select = {
    id: true,
    status: true,
    versionNumber: true,
    correctionOfId: true,
  } as const;
  const active = await tx.programVersion.findFirst({
    where: {
      programId: pending.programId,
      status: ProgramVersionStatus.ACTIVE,
    },
    select: { ...select, effectiveSemester: { select: { startDate: true } } },
  });
  if (!active) return false;
  const activeStart = active.effectiveSemester?.startDate;
  if (activeStart && toIsoDay(activeStart) !== toIsoDay(start)) {
    return activeStart > start;
  }
  if (pending.correctionOfId || active.correctionOfId) {
    const rows = await tx.programVersion.findMany({
      where: {
        programId: pending.programId,
        status: ProgramVersionStatus.HISTORICAL,
      },
      select,
    });
    const history = new Map(rows.map((row) => [row.id, row]));
    const base = originalEdition(pending, history);
    const current = originalEdition(active, history);
    if (base.id !== current.id)
      return compareHeldVersionsDesc(current, base) < 0;
  }
  return compareHeldVersionsDesc(active, pending) < 0;
}

// Called under the program lock on both immediate promotion and scheduled activation.
// A syllabus release may win before its PROGRAM_INFO base if an earlier job failed.
// Follow unactivated copies of this major or an explicit correction chain.
// A historic snapshot alone is not authority to change the current major.
export async function syncActiveProgramMajor(
  tx: Prisma.TransactionClient,
  version: Pick<
    ProgramVersion,
    | 'id'
    | 'programId'
    | 'status'
    | 'majorCode'
    | 'previousVersionId'
    | 'correctionOfId'
  >,
  requestType: ChangeRequestType | undefined,
): Promise<void> {
  const { programId, majorCode } = version;
  if (version.status !== ProgramVersionStatus.ACTIVE || !majorCode) return;

  let previousVersionId = version.previousVersionId;
  let correctionOfId = version.correctionOfId;
  const visited = new Set([version.id]);
  while (requestType !== ChangeRequestType.PROGRAM_INFO) {
    const id = correctionOfId ?? previousVersionId;
    if ((!correctionOfId && !requestType) || !id || visited.has(id)) return;
    visited.add(id);
    const previous = await tx.programVersion.findUnique({
      where: {
        id,
        programId,
        ...(correctionOfId
          ? { status: ProgramVersionStatus.HISTORICAL }
          : {
              majorCode,
              OR: [
                { status: 'PENDING' },
                {
                  status: 'HISTORICAL',
                  correctedBy: { status: { not: 'DRAFT' } },
                },
              ],
            }),
      },
      select: {
        majorCode: true,
        correctionOfId: true,
        previousVersionId: true,
        originRequest: { select: { requestType: true } },
      },
    });
    if (!previous) return;
    if (correctionOfId && previous.majorCode !== majorCode) break;
    requestType = previous.originRequest?.requestType;
    previousVersionId = previous.previousVersionId;
    correctionOfId = previous.correctionOfId;
  }

  const major = await tx.major.findUnique({
    where: { majorCode },
    select: { id: true },
  });
  if (major?.id) {
    await tx.program.update({
      where: { id: programId },
      data: { majorId: major.id },
    });
  }
}

// PB-06: a due version becomes Active unless a later edition already took effect.
// Safe to run twice: a version that is no longer Pending is left alone, and the request closes (and notifies) once.
@Injectable()
export class VersionActivator {
  constructor(
    private readonly recorder: ApprovalRecorder,
    private readonly notifier: RequestNotifier,
  ) {}

  async activate(
    tx: Prisma.TransactionClient,
    versionId: string,
    today: Date = todayDate(),
  ): Promise<boolean> {
    const version = await tx.programVersion.findUniqueOrThrow({
      where: { id: versionId },
    });
    if (
      version.status !== ProgramVersionStatus.PENDING ||
      !version.effectiveSemesterId
    ) {
      return false;
    }
    // Locks in one order everywhere: semester, request, program (a start-date edit takes the same order).
    const siblings = version.originRequestId
      ? await tx.syllabus.findMany({
          where: {
            originRequestId: version.originRequestId,
            status: 'PENDING',
            effectiveSemester: { startDate: { lte: today } },
          },
          select: { id: true, courseId: true, effectiveSemesterId: true },
        })
      : [];
    await lockSemesters(tx, [
      version.effectiveSemesterId,
      ...siblings.map((row) => row.effectiveSemesterId),
    ]);
    const semester = await tx.semester.findUniqueOrThrow({
      where: { id: version.effectiveSemesterId },
    });
    if (!semester.startDate || toIsoDay(semester.startDate) > toIsoDay(today)) {
      return false;
    }
    const requestId = version.originRequestId;
    const claimedRequest = requestId
      ? await this.claimRequest(tx, requestId)
      : false;
    await lockPrograms(tx, [version.programId]);
    const fresh = await tx.programVersion.findUniqueOrThrow({
      where: { id: versionId },
      select: {
        status: true,
        effectiveSemesterId: true,
        originRequest: { select: { requestType: true } },
      },
    });
    if (
      fresh.status !== ProgramVersionStatus.PENDING ||
      fresh.effectiveSemesterId !== version.effectiveSemesterId
    )
      return false;
    // A retry can arrive after a successor committed. Still settle the pending
    // row and its request, without disturbing that successor or any assignments.
    const retired = await superseded(tx, version, semester.startDate);
    if (!retired) {
      await tx.programVersion.updateMany({
        where: {
          programId: version.programId,
          status: ProgramVersionStatus.ACTIVE,
        },
        data: { status: ProgramVersionStatus.HISTORICAL },
      });
    }
    const status = retired
      ? ProgramVersionStatus.HISTORICAL
      : ProgramVersionStatus.ACTIVE;
    const flipped = await tx.programVersion.updateMany({
      where: { id: versionId, status: ProgramVersionStatus.PENDING },
      data: { status },
    });
    if (flipped.count === 0) {
      throw new AppException(APPROVAL_ERRORS.REQUEST_STATE_CHANGED);
    }
    if (!retired && (requestId || version.correctionOfId)) {
      await syncActiveProgramMajor(
        tx,
        { ...version, status },
        fresh.originRequest?.requestType,
      );
    }
    if (requestId) {
      await lockCourses(
        tx,
        siblings.map((row) => row.courseId),
      );
      for (const row of siblings) await this.publishDue(tx, row, today);
      if (claimedRequest)
        await this.closeIfReady(
          tx,
          requestId,
          version.effectiveSemesterId,
          version.publishedById,
        );
    }
    return true;
  }

  async activateSyllabus(
    tx: Prisma.TransactionClient,
    syllabusId: string,
    today = todayDate(),
  ): Promise<boolean> {
    const row = await tx.syllabus.findUniqueOrThrow({
      where: { id: syllabusId },
    });
    if (row.status !== 'PENDING' || !row.effectiveSemesterId) return false;
    await lockSemester(tx, row.effectiveSemesterId);
    const semester = await tx.semester.findUniqueOrThrow({
      where: { id: row.effectiveSemesterId },
      select: { startDate: true },
    });
    if (!semester.startDate || semester.startDate > today) return false;
    const claimed =
      row.originRequestId && (await this.claimRequest(tx, row.originRequestId));
    await lockCourses(tx, [row.courseId]);
    if (!(await this.publishDue(tx, row, today))) return false;
    if (claimed && row.originRequestId)
      await this.closeIfReady(
        tx,
        row.originRequestId,
        row.effectiveSemesterId,
        null,
      );
    return true;
  }

  // Re-read after locking. A retry for an older revision must never undo a later publication.
  private async publishDue(
    tx: Prisma.TransactionClient,
    row: { id: string; courseId: string; effectiveSemesterId: string | null },
    today: Date,
  ) {
    const fresh = await tx.syllabus.findUniqueOrThrow({
      where: { id: row.id },
      include: { effectiveSemester: { select: { startDate: true } } },
    });
    const start = fresh.effectiveSemester?.startDate;
    if (
      fresh.status !== 'PENDING' ||
      fresh.effectiveSemesterId !== row.effectiveSemesterId ||
      !start ||
      toIsoDay(start) > toIsoDay(today)
    )
      return false;
    const current = await tx.syllabus.findFirst({
      where: { courseId: row.courseId, status: 'PUBLISHED' },
      select: { revisionNumber: true },
    });
    const retired =
      (current?.revisionNumber ?? 0) > (fresh.revisionNumber ?? 0);
    if (!retired)
      await tx.syllabus.updateMany({
        where: { courseId: row.courseId, status: 'PUBLISHED' },
        data: { status: 'HISTORICAL' },
      });
    await tx.syllabus.update({
      where: { id: row.id, status: 'PENDING' },
      data: { status: retired ? 'HISTORICAL' : 'PUBLISHED' },
    });
    return true;
  }

  private async closeIfReady(
    tx: Prisma.TransactionClient,
    requestId: string,
    semesterId: string,
    actorId: string | null,
  ) {
    const where = { originRequestId: requestId, status: 'PENDING' } as const;
    if (
      (await tx.programVersion.count({ where })) ||
      (await tx.syllabus.count({ where }))
    )
      return;
    await this.recorder.close(tx, requestId, ChangeRequestStatus.EFFECTIVE);
    const request = await tx.changeRequest.findUniqueOrThrow({
      where: { id: requestId },
    });
    await this.notifier.effective(
      tx,
      request,
      semesterId,
      actorId ?? request.createdById,
    );
  }

  // Touches the request row only while it is Approved: a request already Effective is never closed or notified again.
  private async claimRequest(
    tx: Prisma.TransactionClient,
    requestId: string,
  ): Promise<boolean> {
    const { count } = await tx.changeRequest.updateMany({
      where: { id: requestId, status: ChangeRequestStatus.APPROVED },
      data: { updatedAt: new Date() },
    });
    return count > 0;
  }
}
