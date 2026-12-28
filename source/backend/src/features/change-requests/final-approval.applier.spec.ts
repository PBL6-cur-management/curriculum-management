import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ChangeRequestType,
  type ChangeRequest,
  type Prisma,
} from '../../generated/prisma/client.js';
import { applyApprovedCourseField } from '../../shared/courses/course.writer.js';
import {
  createRelation,
  removeRelation,
  updateRelationMinScore,
} from '../../shared/courses/course-relation.writer.js';
import type { ConsistencyChecker } from '../../shared/curriculum/consistency-checker.js';
import { CONSISTENCY_ERRORS } from '../../shared/curriculum/consistency-errors.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { COURSE_WRITE_ERRORS } from '../../shared/courses/course-write.errors.js';
import type { VersionContentCopier } from '../../shared/programs/version-content.copier.js';
import type { SyllabusPublisher } from '../../shared/releases/syllabus.publisher.js';
import type { VersionPublisher } from '../../shared/releases/version.publisher.js';
import { FinalApprovalApplier } from './final-approval.applier.js';

vi.mock('../../shared/courses/course.writer.js', () => ({
  applyApprovedCourseField: vi.fn(),
}));
vi.mock('../../shared/courses/course-relation.writer.js', () => ({
  createRelation: vi.fn(),
  updateRelationMinScore: vi.fn(),
  removeRelation: vi.fn(),
}));
vi.mock(
  '../../shared/releases/version.publisher.js',
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    repointCourseLinks: vi.fn().mockResolvedValue(0),
  }),
);

const base = {
  id: 'base',
  programId: 'p1',
  versionNumber: '1.2',
  effectiveSemesterId: 'sem0',
  programName: 'CT',
  majorCode: 'M',
  majorName: 'N',
  semesterCount: 8,
  totalCredits: 1,
  compulsoryCredits: 1,
  electiveCredits: 0,
};
const semester = {
  id: 'sem',
  semesterCode: 'S',
  academicYear: 'Y',
  termInYear: 1,
  startDate: new Date('2026-09-07T00:00:00.000Z'),
  createdAt: new Date(),
  updatedAt: new Date(),
};
const NOW = new Date('2026-10-19T03:00:00.000Z');
const context = {
  dto: {
    decisionNumber: 'QD',
    signedDate: '2026-10-01',
    effectiveSemesterId: 'sem',
  },
  semester,
  actorId: 'office',
  now: NOW,
  today: new Date('2026-10-19T00:00:00.000Z'),
};

function requestOf(patch: Partial<ChangeRequest>): ChangeRequest {
  return {
    id: 'r1',
    requestType: ChangeRequestType.CURRICULUM,
    targetType: 'PROGRAM',
    programId: 'p1',
    courseId: null,
    ...patch,
  } as ChangeRequest;
}

describe('FinalApprovalApplier', () => {
  let tx: Record<string, unknown>;
  let db: {
    cohort: { count: ReturnType<typeof vi.fn> };
    programVersion: Record<string, ReturnType<typeof vi.fn>>;
    syllabus: Record<string, ReturnType<typeof vi.fn>>;
    semester: { findUnique: ReturnType<typeof vi.fn> };
    approvalStep: { findMany: ReturnType<typeof vi.fn> };
    program: { findMany: ReturnType<typeof vi.fn> };
    changeItem: { findMany: ReturnType<typeof vi.fn> };
    curriculumItem: { updateMany: ReturnType<typeof vi.fn> };
  };
  let consistency: { assertPasses: ReturnType<typeof vi.fn> };
  let publisher: { promote: ReturnType<typeof vi.fn> };
  let syllabi: { publishFromRequest: ReturnType<typeof vi.fn> };
  let copier: { copy: ReturnType<typeof vi.fn> };
  let applier: FinalApprovalApplier;
  const run = (request: ChangeRequest, extra: object = {}) =>
    applier.apply(tx as unknown as Prisma.TransactionClient, request, {
      ...context,
      ...extra,
    } as never);

  beforeEach(() => {
    vi.clearAllMocks();
    db = {
      cohort: { count: vi.fn().mockResolvedValue(0) },
      programVersion: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          id: 'copy',
          programId: 'p1',
          baseVersionId: base.id,
        }),
        findFirst: vi.fn().mockResolvedValue(base),
        findMany: vi
          .fn()
          .mockResolvedValue([
            { ...base, id: 'old', versionNumber: '1.0' },
            base,
          ]),
        create: vi.fn().mockResolvedValue({ id: 'shell' }),
      },
      syllabus: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'scopy' }),
      },
      semester: {
        findUnique: vi.fn().mockResolvedValue({
          startDate: new Date('2026-01-01T00:00:00.000Z'),
        }),
      },
      approvalStep: {
        findMany: vi.fn().mockResolvedValue([
          ...['pa', 'pb', 'pc', 'p-cntt', 'p-dtvt', 'p1', 'p2'].map(
            (forProgramId) => ({
              approvalLevel: 2,
              forProgramId,
              action: 'APPROVE',
              isSkipped: false,
            }),
          ),
          {
            approvalLevel: 3,
            forFacultyId: 'f',
            action: 'APPROVE',
            isSkipped: false,
          },
        ]),
      },
      program: {
        findMany: vi.fn(({ where }: { where: { id: { in: string[] } } }) =>
          Promise.resolve(where.id.in.map((id) => ({ id, facultyId: 'f' }))),
        ),
      },
      changeItem: { findMany: vi.fn().mockResolvedValue([]) },
      curriculumItem: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      } as never,
    };
    tx = { ...db, $queryRaw: vi.fn().mockResolvedValue([]) };
    consistency = { assertPasses: vi.fn().mockResolvedValue(undefined) };
    publisher = {
      promote: vi.fn((_tx: unknown, input: { versionNumber: string }) =>
        Promise.resolve({ id: 'released', status: 'ACTIVE', ...input }),
      ),
    };
    syllabi = {
      publishFromRequest: vi
        .fn()
        .mockResolvedValue({ revision: { id: 'rev2' } }),
    };
    copier = { copy: vi.fn().mockResolvedValue(undefined) };
    applier = new FinalApprovalApplier(
      consistency as unknown as ConsistencyChecker,
      publisher as unknown as VersionPublisher,
      syllabi as unknown as SyllabusPublisher,
      copier as unknown as VersionContentCopier,
    );
  });

  describe('a program request', () => {
    it('promotes the working copy as the next major for a curriculum change, on the newest released version', async () => {
      const released = await run(requestOf({}));

      expect(publisher.promote).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          versionId: 'copy',
          programId: 'p1',
          versionNumber: '2.0',
          previousVersionId: 'base',
          originRequestId: 'r1',
          decisionNumber: 'QD',
          publisherId: 'office',
          cohortIds: [],
        }),
      );
      expect(released).toHaveLength(1);
    });

    it.each(
      [[], [{ id: 'other' }], [{ id: 'one' }, { id: 'more' }]].map(
        (conflicts) => ({ conflicts }),
      ),
    )('rejects changed replacement sets %j', async ({ conflicts }) => {
      tx.cohortVersion = { findMany: vi.fn().mockResolvedValue(conflicts) };
      db.cohort.count.mockResolvedValue(1);
      await expect(
        run(requestOf({}), {
          dto: {
            ...context.dto,
            cohortIds: ['k'],
            replaceSameSemesterAssignments: true,
            expectedReplacedAssignmentIds: ['one'],
          },
        }),
      ).rejects.toMatchObject({ code: 'APPROVAL_PREVIEW_CHANGED' });
      expect(publisher.promote).not.toHaveBeenCalled();
    });
    it('rejects replaceSameSemesterAssignments when conflicts exist but expectedReplacedAssignmentIds is omitted (P1-5)', async () => {
      tx.cohortVersion = {
        findMany: vi.fn().mockResolvedValue([{ id: 'conflict-1' }]),
      };
      db.cohort.count.mockResolvedValue(1);
      await expect(
        run(requestOf({}), {
          dto: {
            ...context.dto,
            cohortIds: ['k'],
            replaceSameSemesterAssignments: true,
          },
        }),
      ).rejects.toMatchObject({ code: 'APPROVAL_PREVIEW_CHANGED' });
      expect(publisher.promote).not.toHaveBeenCalled();
    });

    it('rejects a stale expectedImpactRevision on PROGRAM_VERSION approval when cohort assignments change (P0-4)', async () => {
      tx.cohortVersion = {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'cv-1',
            cohortId: 'k26',
            programVersionId: 'base',
            fromSemesterId: 'sem',
            statusRevision: 2,
            programVersion: { programId: 'p1' },
          },
        ]),
      };
      await expect(
        run(requestOf({}), {
          dto: {
            ...context.dto,
            expectedImpactRevision: '0'.repeat(64),
          },
        }),
      ).rejects.toMatchObject({ code: 'APPROVAL_PREVIEW_CHANGED' });
      expect(publisher.promote).not.toHaveBeenCalled();
    });

    it('takes a minor number for program info', async () => {
      await run(requestOf({ requestType: ChangeRequestType.PROGRAM_INFO }));

      expect(publisher.promote.mock.calls[0][1].versionNumber).toBe('1.3');
    });

    it('rejects a competing release that won the program lock after the initial stale check', async () => {
      db.programVersion.findFirst.mockResolvedValue(null);
      db.programVersion.findMany.mockResolvedValue([
        base,
        { ...base, id: 'competing', status: 'PENDING', versionNumber: '1.3' },
      ]);

      await expect(run(requestOf({}))).rejects.toMatchObject({
        code: 'STALE_BASE',
      });
      expect(publisher.promote).not.toHaveBeenCalled();
    });

    it('checks consistency in the promotion transaction', async () => {
      const released = await run(requestOf({}));
      expect(consistency.assertPasses).toHaveBeenCalledWith('copy', tx);
      expect(released).toHaveLength(1);
    });

    it('refuses a semester earlier than the version it builds on', async () => {
      db.semester.findUnique.mockResolvedValue({
        startDate: new Date('2027-01-01T00:00:00.000Z'),
      });

      await expect(run(requestOf({}))).rejects.toMatchObject({
        code: 'EFFECTIVE_BEFORE_BASE',
      });
      expect(publisher.promote).not.toHaveBeenCalled();
    });

    it('refuses an unknown cohort before anything is written', async () => {
      db.cohort.count.mockResolvedValue(0);

      await expect(
        run(requestOf({}), {
          dto: { ...context.dto, cohortIds: ['gone'] },
        }),
      ).rejects.toMatchObject({ code: 'COHORT_NOT_FOUND' });
      expect(publisher.promote).not.toHaveBeenCalled();
    });
  });

  describe('a syllabus request', () => {
    const syllabusRequest = requestOf({
      requestType: ChangeRequestType.SYLLABUS_CONTENT,
      targetType: 'COURSE',
      programId: null,
      courseId: 'c1',
    });
    const target = (programId: string) => ({
      ...base,
      id: `base-${programId}`,
      programId,
      versionNumber: '1.0',
      createdAt: new Date(),
      program: { programCode: programId },
      _count: { curriculumItems: 1 },
      effectiveSemester: { startDate: new Date('2026-01-01T00:00:00.000Z') },
      status: 'ACTIVE',
    });

    it('makes a minor version for every program that holds the course, pinned to the new revision', async () => {
      db.programVersion.findMany.mockImplementation(
        (args: { where: { sourceRequestId?: null } }) =>
          Promise.resolve(
            args.where.sourceRequestId === null
              ? [target('pa'), target('pb'), target('pc')]
              : [{ versionNumber: '1.0' }],
          ),
      );

      const released = await run(syllabusRequest);

      expect(syllabi.publishFromRequest).toHaveBeenCalledWith(
        tx,
        'scopy',
        'r1',
        NOW,
        expect.objectContaining({
          effectiveSemesterId: 'sem',
          documentNumber: 'QD',
        }),
        semester.startDate,
        context.today,
      );
      expect(released).toHaveLength(3);
      expect(db.programVersion.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          programId: 'pa',
          sourceRequestId: syllabusRequest.id,
          baseVersionId: 'base-pa',
        }),
        select: { id: true },
      });
      expect(copier.copy).toHaveBeenCalledTimes(3);
      expect(db.curriculumItem.updateMany).toHaveBeenCalledTimes(3);
      expect(db.curriculumItem.updateMany).toHaveBeenCalledWith({
        where: { versionId: 'shell', courseId: 'c1' },
        data: { syllabusId: 'rev2' },
      });
      expect(
        publisher.promote.mock.calls.map((call) => call[1].versionNumber),
      ).toEqual(['1.1', '1.1', '1.1']);
    });

    it('keeps the syllabus decision number empty when only a proposal letter is numbered', async () => {
      db.programVersion.findMany.mockResolvedValue([]);
      await run(
        { ...syllabusRequest, basisDocumentNumber: 'TT-15' },
        { dto: { ...context.dto, decisionNumber: null } },
      );
      expect(syllabi.publishFromRequest).toHaveBeenCalledWith(
        tx,
        'scopy',
        'r1',
        NOW,
        expect.objectContaining({ documentNumber: null }),
        semester.startDate,
        context.today,
      );
    });

    it('aborts if a copied curriculum failed to pin the changed course', async () => {
      db.programVersion.findMany.mockResolvedValue([target('pa')]);
      db.curriculumItem.updateMany.mockResolvedValue({ count: 0 });

      await expect(run(syllabusRequest)).rejects.toMatchObject({
        code: 'ITEM_APPLY_FAILED',
        message: expect.stringContaining('pa'),
      });
      expect(publisher.promote).not.toHaveBeenCalled();
    });

    it('publishes the revision and creates no version when no program holds the course', async () => {
      db.programVersion.findMany.mockResolvedValue([]);

      expect(await run(syllabusRequest)).toEqual([]);
      expect(syllabi.publishFromRequest).toHaveBeenCalledTimes(1);
      expect(publisher.promote).not.toHaveBeenCalled();
    });

    it('rejects cohort assignments when there is no program to receive them', async () => {
      db.cohort.count.mockResolvedValue(1);
      db.programVersion.findMany.mockResolvedValue([]);
      await expect(
        run(syllabusRequest, { dto: { ...context.dto, cohortIds: ['k1'] } }),
      ).rejects.toMatchObject({ code: 'COHORTS_NOT_ALLOWED' });
      expect(syllabi.publishFromRequest).not.toHaveBeenCalled();
    });

    it('does not enroll a cohort with no active assignments', async () => {
      const withCohort = { dto: { ...context.dto, cohortIds: ['k1'] } };
      db.cohort.count.mockResolvedValue(1);
      db.programVersion.findMany.mockImplementation(
        (args: { where: { sourceRequestId?: null } }) =>
          Promise.resolve(
            args.where.sourceRequestId === null
              ? [target('pa'), target('pb')]
              : [{ versionNumber: '1.0' }],
          ),
      );
      tx.cohortVersion = { findMany: vi.fn().mockResolvedValue([]) };
      const released = await run(syllabusRequest, withCohort);
      expect(released).toHaveLength(2);
      expect(publisher.promote).toHaveBeenCalledTimes(2);
      expect(publisher.promote.mock.calls[0][1].cohortIds).toEqual([]);
      expect(publisher.promote.mock.calls[1][1].cohortIds).toEqual([]);
    });

    it('only assigns an already-enrolled cohort to affected programs it actively follows', async () => {
      const withCohort = {
        dto: {
          ...context.dto,
          cohortIds: ['k26'],
          replaceSameSemesterAssignments: true,
        },
      };
      db.cohort.count.mockResolvedValue(1);
      tx.cohortVersion = {
        findMany: vi.fn((args?: { where?: { OR?: unknown } }) => {
          if (args?.where?.OR) return Promise.resolve([]);
          return Promise.resolve([
            {
              id: 'cv-pa',
              cohortId: 'k26',
              programVersionId: 'base-pa',
              fromSemesterId: 'sem0',
              statusRevision: 0,
              programVersion: { programId: 'pa' },
            },
            {
              id: 'cv-other',
              cohortId: 'k26',
              programVersionId: 'base-other',
              fromSemesterId: 'sem0',
              statusRevision: 0,
              programVersion: { programId: 'other-program' },
            },
          ]);
        }),
      };
      db.programVersion.findMany.mockImplementation(
        (args: { where: { sourceRequestId?: null } }) =>
          Promise.resolve(
            args.where.sourceRequestId === null
              ? [target('pa'), target('pb')]
              : [{ versionNumber: '1.0' }],
          ),
      );
      const released = await run(syllabusRequest, withCohort);
      expect(released).toHaveLength(2);
      expect(publisher.promote.mock.calls[0][1]).toMatchObject({
        programId: 'pa',
        cohortIds: ['k26'],
        replaceSameSemesterAssignments: true,
      });
      expect(publisher.promote.mock.calls[1][1]).toMatchObject({
        programId: 'pb',
        cohortIds: [],
        replaceSameSemesterAssignments: true,
      });
    });

    it('allows syllabus fan-out even when another frozen course in an affected program lacks a pinned syllabus', async () => {
      db.programVersion.findMany.mockImplementation(
        (args: { where: { sourceRequestId?: null } }) =>
          Promise.resolve(
            args.where.sourceRequestId === null
              ? [target('pa')]
              : [{ versionNumber: '1.0' }],
          ),
      );
      (
        db.curriculumItem as unknown as {
          findMany: ReturnType<typeof vi.fn>;
        }
      ).findMany.mockResolvedValue([
        {
          courseId: 'c-missing',
          syllabusId: null,
          courseNameSnapshot: 'Môn Y',
          creditsSnapshot: 3,
          course: { courseCode: 'IT9999' },
        },
      ]);
      db.syllabus.findMany = vi.fn().mockResolvedValue([]);

      await expect(run(syllabusRequest)).resolves.toHaveLength(1);
      expect(publisher.promote).toHaveBeenCalledTimes(1);
    });

    it('rolls everything back when the third program fails its consistency check', async () => {
      db.programVersion.findMany.mockImplementation(
        (args: { where: { sourceRequestId?: null } }) =>
          Promise.resolve(
            args.where.sourceRequestId === null
              ? [target('pa'), target('pb'), target('pc')]
              : [],
          ),
      );
      publisher.promote
        .mockResolvedValueOnce({ id: 'pa-v2' })
        .mockResolvedValueOnce({ id: 'pb-v2' })
        .mockRejectedValueOnce(new Error('PROMOTE_FAILED'));

      await expect(run(syllabusRequest)).rejects.toThrow('PROMOTE_FAILED');
      // The exception unwinds the caller's transaction: two promotions happened inside it and none survive.
      expect(publisher.promote).toHaveBeenCalledTimes(3);
    });

    it('is strictly all-or-nothing when 1 of 2 programs fails with an AppException: names the failing program and does not silently skip', async () => {
      const cntt = {
        ...target('p-cntt'),
        program: { programCode: 'CNTT' },
      };
      const dtvt = {
        ...target('p-dtvt'),
        program: { programCode: 'DTVT' },
      };
      db.programVersion.findMany.mockImplementation(
        (args: { where: { sourceRequestId?: null } }) =>
          Promise.resolve(
            args.where.sourceRequestId === null
              ? [cntt, dtvt]
              : [{ versionNumber: '1.0' }],
          ),
      );
      publisher.promote
        .mockResolvedValueOnce({ id: 'cntt-v2' })
        .mockRejectedValueOnce(
          new AppException(CONSISTENCY_ERRORS.CONSISTENCY_FAILED, [
            {
              field: 'MISSING_SYLLABUS',
              constraints: ['Học phần EE101 chưa có đề cương.'],
            },
          ]),
        );

      const rejection = run(syllabusRequest);
      await expect(rejection).rejects.toBeInstanceOf(AppException);
      await expect(rejection).rejects.toMatchObject({
        code: 'CONSISTENCY_FAILED',
        message: expect.stringContaining('DTVT'),
        details: [
          {
            field: 'DTVT:MISSING_SYLLABUS',
            constraints: ['Học phần EE101 chưa có đề cương.'],
          },
        ],
      });
      expect(publisher.promote).toHaveBeenCalledTimes(2);
    });

    it('propagates EFFECTIVE_BEFORE_BASE with the failing program code in a multi-program fan-out', async () => {
      const cntt = {
        ...target('p-cntt'),
        program: { programCode: 'CNTT' },
      };
      const dtvt = {
        ...target('p-dtvt'),
        effectiveSemesterId: 'sem-future',
        program: { programCode: 'DTVT' },
      };
      db.programVersion.findMany.mockImplementation(
        (args: { where: { sourceRequestId?: null } }) =>
          Promise.resolve(
            args.where.sourceRequestId === null
              ? [cntt, dtvt]
              : [{ versionNumber: '1.0' }],
          ),
      );
      db.semester.findUnique.mockImplementation(
        ({ where }: { where: { id: string } }) =>
          Promise.resolve({
            startDate:
              where.id === 'sem-future'
                ? new Date('2027-01-01T00:00:00.000Z')
                : new Date('2026-01-01T00:00:00.000Z'),
          }),
      );

      await expect(run(syllabusRequest)).rejects.toMatchObject({
        code: 'EFFECTIVE_BEFORE_BASE',
        message: expect.stringContaining('DTVT'),
        details: [{ field: 'programCode', constraints: ['DTVT'] }],
      });
    });
  });

  describe('a course request', () => {
    beforeEach(() => {
      db.programVersion.findMany.mockResolvedValue([]);
    });

    const courseRequest = requestOf({
      requestType: ChangeRequestType.COURSE_RELATION,
      targetType: 'COURSE',
      programId: null,
      courseId: 'c1',
    });
    const item = (label: string, newValue: object) => ({
      label,
      newValue: { ...newValue },
    });

    it('applies each authored item through the writer that owns its rule, in authored order, and makes no version', async () => {
      db.changeItem.findMany.mockResolvedValue([
        item('Tín chỉ', {
          operation: 'SET_COURSE_FIELD',
          field: 'credits',
          value: '4',
        }),
        item('Thêm', {
          operation: 'ADD_RELATION',
          sourceCourseId: 'a',
          targetCourseId: 'b',
          relationType: 'PREREQUISITE',
          minScore: null,
        }),
        item('Ngưỡng', {
          operation: 'UPDATE_RELATION',
          relationId: 'rel1',
          minScore: '2',
        }),
        item('Gỡ', { operation: 'REMOVE_RELATION', relationId: 'rel2' }),
      ]);

      expect(await run(courseRequest)).toEqual([]);

      expect(applyApprovedCourseField).toHaveBeenCalledWith(
        tx,
        'c1',
        'credits',
        '4',
      );
      expect(createRelation).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({ sourceCourseId: 'a', targetCourseId: 'b' }),
      );
      expect(updateRelationMinScore).toHaveBeenCalledWith(tx, 'rel1', '2');
      expect(removeRelation).toHaveBeenCalledWith(tx, 'rel2');
      expect(publisher.promote).not.toHaveBeenCalled();
    });

    it('names the item a writer refused and applies nothing after it', async () => {
      db.changeItem.findMany.mockResolvedValue([
        item('Tên học phần', {
          operation: 'SET_COURSE_FIELD',
          field: 'courseName',
          value: 'X',
        }),
        item('Vòng tiên quyết', {
          operation: 'ADD_RELATION',
          sourceCourseId: 'a',
          targetCourseId: 'b',
          relationType: 'PREREQUISITE',
          minScore: null,
        }),
        item('Gỡ', { operation: 'REMOVE_RELATION', relationId: 'rel2' }),
      ]);
      vi.mocked(createRelation).mockRejectedValue(
        new AppException(COURSE_WRITE_ERRORS.COURSE_CANCELLED),
      );

      await expect(run(courseRequest)).rejects.toMatchObject({
        code: 'ITEM_APPLY_FAILED',
        details: [
          { field: 'Vòng tiên quyết', constraints: ['COURSE_CANCELLED'] },
        ],
      });
      expect(removeRelation).not.toHaveBeenCalled();
    });

    it('refuses an operation a course request may not carry', async () => {
      db.changeItem.findMany.mockResolvedValue([
        item('Thêm thành viên', { operation: 'ADD_MEMBER' }),
      ]);

      await expect(run(courseRequest)).rejects.toMatchObject({
        code: 'ITEM_APPLY_FAILED',
      });
    });

    it('takes no cohorts when no program uses the course', async () => {
      db.cohort.count.mockResolvedValue(1);

      await expect(
        run(courseRequest, { dto: { ...context.dto, cohortIds: ['k1'] } }),
      ).rejects.toMatchObject({ code: 'COHORTS_NOT_ALLOWED' });
    });

    it('fans out a new minor version with updated courseNameSnapshot and creditsSnapshot to every affected program', async () => {
      db.changeItem.findMany.mockResolvedValue([
        item('Tên học phần', {
          operation: 'SET_COURSE_FIELD',
          field: 'courseName',
          value: 'Mạch Mạch Điện',
        }),
      ]);
      db.programVersion.findMany.mockImplementation(
        (args: { where: { sourceRequestId?: null } }) =>
          Promise.resolve(
            args.where.sourceRequestId === null
              ? [
                  {
                    id: 'pv-15',
                    programId: 'p-dtvt',
                    versionNumber: '15.0',
                    createdAt: new Date('2026-01-01T00:00:00.000Z'),
                    program: { programCode: 'DTVT-CTTT-KS' },
                    effectiveSemester: {
                      startDate: new Date('2026-01-01T00:00:00.000Z'),
                    },
                    _count: { curriculumItems: 1 },
                  },
                ]
              : [{ versionNumber: '15.0' }],
          ),
      );
      (tx as Record<string, unknown>).course = {
        findUnique: vi.fn().mockResolvedValue({
          courseName: 'Mạch Mạch Điện',
          credits: '3',
        }),
      };

      const released = await run(courseRequest);

      expect(released).toHaveLength(1);
      expect(db.curriculumItem.updateMany).toHaveBeenCalledWith({
        where: { versionId: 'shell', courseId: 'c1' },
        data: { courseNameSnapshot: 'Mạch Mạch Điện' },
      });
      expect(publisher.promote).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          programId: 'p-dtvt',
          versionNumber: '15.1',
          preserveSnapshots: true,
        }),
      );
    });
  });
});
