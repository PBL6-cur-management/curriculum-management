import { toIsoDay } from '../time/today.js';
import {
  pickIssuedSyllabusForEffectiveDate,
  PUBLISHABLE_SYLLABUS_SELECT,
  syllabusPublishIssues,
} from './syllabus-release-issues.js';
import { Injectable } from '@nestjs/common';
import {
  SyllabusStatus,
  type Prisma,
  type Syllabus,
} from '../../generated/prisma/client.js';
import { AppException } from '../exception/app.exception.js';
import { RELEASE_ERRORS } from './release.errors.js';

export interface PublishedRevision {
  revision: Syllabus;
  previous: Syllabus;
}

export interface PublishSyllabusMetadata {
  effectiveSemesterId?: string | null;
  documentNumber?: string | null;
  signedDate?: Date | null;
}

// A future revision leaves the published one intact. The partial index allows one published revision per course.
@Injectable()
export class SyllabusPublisher {
  // A program's first release pins each row. The newest applicable PUBLISHED or PENDING revision
  // at effectiveStart is reused; else the course's plain Draft is published now.
  async publishDraftForFirstPin(
    tx: Prisma.TransactionClient,
    courseId: string,
    now: Date,
    effectiveStart?: Date | null,
  ): Promise<string> {
    const issued = await tx.syllabus.findMany({
      where: {
        courseId,
        status: { in: [SyllabusStatus.PUBLISHED, SyllabusStatus.PENDING] },
        sourceRequestId: null,
      },
      select: {
        id: true,
        status: true,
        revisionNumber: true,
        effectiveSemester: { select: { startDate: true } },
      },
    });
    const chosen = pickIssuedSyllabusForEffectiveDate(issued, effectiveStart);
    if (chosen) {
      return chosen.id;
    }
    // Plain draft writers lock the syllabus row. Validate the committed contents after they finish.
    await tx.$queryRaw`SELECT "id" FROM "Syllabus" WHERE "courseId" = ${courseId} AND "status" = 'DRAFT' AND "sourceRequestId" IS NULL FOR UPDATE`;
    const draft = await tx.syllabus.findFirst({
      where: { courseId, status: SyllabusStatus.DRAFT, sourceRequestId: null },
      select: PUBLISHABLE_SYLLABUS_SELECT,
    });
    if (!draft || syllabusPublishIssues(draft).length) {
      throw new AppException(RELEASE_ERRORS.SYLLABUS_INCOMPLETE);
    }
    await tx.syllabus.update({
      where: { id: draft.id },
      data: { status: SyllabusStatus.PUBLISHED, publishedAt: now },
    });
    return draft.id;
  }

  async publishFromRequest(
    tx: Prisma.TransactionClient,
    copyId: string,
    requestId: string,
    now: Date,
    metadata?: PublishSyllabusMetadata,
    effectiveStart?: Date,
    today?: Date,
  ): Promise<PublishedRevision> {
    const copy = await tx.syllabus.findUniqueOrThrow({
      where: { id: copyId },
      select: {
        ...PUBLISHABLE_SYLLABUS_SELECT,
        sourceRequestId: true,
        baseRevisionId: true,
      },
    });
    if (copy.sourceRequestId !== requestId || !copy.baseRevisionId) {
      throw new AppException(RELEASE_ERRORS.ITEM_APPLY_FAILED);
    }
    if (syllabusPublishIssues(copy).length)
      throw new AppException(RELEASE_ERRORS.SYLLABUS_INCOMPLETE);
    const previous = await tx.syllabus.findUniqueOrThrow({
      where: { id: copy.baseRevisionId },
      include: { effectiveSemester: { select: { startDate: true } } },
    });
    if (
      previous.courseId !== copy.courseId ||
      (previous.status !== SyllabusStatus.PUBLISHED &&
        previous.status !== SyllabusStatus.PENDING)
    ) {
      throw new AppException(RELEASE_ERRORS.ITEM_APPLY_FAILED);
    }
    if (
      effectiveStart &&
      previous.effectiveSemester?.startDate &&
      previous.effectiveSemester.startDate > effectiveStart
    )
      throw new AppException(RELEASE_ERRORS.EFFECTIVE_BEFORE_BASE);
    const pending =
      effectiveStart && today && toIsoDay(effectiveStart) > toIsoDay(today);
    const highest = await tx.syllabus.aggregate({
      where: { courseId: copy.courseId },
      _max: { revisionNumber: true },
    });
    if (!pending)
      await tx.syllabus.updateMany({
        where: { courseId: copy.courseId, status: SyllabusStatus.PUBLISHED },
        data: { status: SyllabusStatus.HISTORICAL },
      });
    const revision = await tx.syllabus.update({
      where: { id: copy.id },
      data: {
        sourceRequestId: null,
        originRequestId: requestId,
        baseRevisionId: null,
        revisionNumber: (highest._max.revisionNumber ?? 0) + 1,
        previousVersionId: previous.id,
        status: pending ? SyllabusStatus.PENDING : SyllabusStatus.PUBLISHED,
        publishedAt: now,
        ...(metadata?.effectiveSemesterId !== undefined && {
          effectiveSemesterId: metadata.effectiveSemesterId,
        }),
        ...(metadata?.documentNumber !== undefined && {
          documentNumber: metadata.documentNumber,
        }),
        ...(metadata?.signedDate !== undefined && {
          signedDate: metadata.signedDate,
        }),
      },
    });
    return { revision, previous };
  }
}
