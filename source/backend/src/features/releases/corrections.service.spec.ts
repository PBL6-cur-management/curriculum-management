import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ScopeSource, ScopeType } from '../../generated/prisma/client.js';
import {
  AccessContext,
  type ActiveAssignment,
} from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import type { ConsistencyChecker } from '../../shared/curriculum/consistency-checker.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import type { VersionContentCopier } from '../../shared/programs/version-content.copier.js';
import type { VersionActivator } from '../../shared/releases/version.activator.js';
import type { VersionPublisher } from '../../shared/releases/version.publisher.js';
import { CorrectionsService } from './corrections.service.js';
import type { VersionHistoryReader } from './version-history.reader.js';

function holder(mode: 'DIRECT' | 'VIA_REQUEST', scope: 'ALL' | 'SCOPED') {
  const assignment: ActiveAssignment = {
    assignmentId: null,
    roleId: 'r',
    roleCode: 'R',
    roleName: 'R',
    scopeSource: ScopeSource.NONE,
    scopeType: ScopeType.SYSTEM,
    scopeUnit: null,
    scope: {
      all: scope === 'ALL',
      orgUnitIds: new Set(),
      subjectGroupIds: new Set(),
      programIds: new Set(),
      studentIds: new Set(),
    },
    permissions: new Map([[PERMISSIONS.VERSION_CORRECT, { mode, scope }]]),
  };
  return new AccessContext('office', [assignment]);
}
const R1 = holder('DIRECT', 'ALL');
const R3 = holder('VIA_REQUEST', 'SCOPED');

const original = {
  id: 'v1',
  programId: 'p1',
  status: 'ACTIVE',
  versionNumber: '1.9',
  decisionNumber: 'QD-1',
  signedDate: new Date('2026-09-01T00:00:00.000Z'),
  effectiveSemesterId: 'sem',
  originRequestId: 'req',
  programName: 'CT',
  majorCode: 'M',
  majorName: 'N',
  semesterCount: 8,
  totalCredits: 150,
  compulsoryCredits: 140,
  electiveCredits: 10,
};

describe('CorrectionsService', () => {
  let calls: string[];
  let programVersion: Record<string, ReturnType<typeof vi.fn>>;
  let cohortVersion: {
    findMany: ReturnType<typeof vi.fn>;
    count: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let semester: { findUnique: ReturnType<typeof vi.fn> };
  let program: { update: ReturnType<typeof vi.fn> };
  let major: { findUnique: ReturnType<typeof vi.fn> };
  let programTrack: { findMany: ReturnType<typeof vi.fn> };
  let copier: { copy: ReturnType<typeof vi.fn> };
  let publisher: { promote: ReturnType<typeof vi.fn> };
  let activator: { activate: ReturnType<typeof vi.fn> };
  let consistency: { assertPasses: ReturnType<typeof vi.fn> };
  let history: { detail: ReturnType<typeof vi.fn> };
  let service: CorrectionsService;

  beforeEach(() => {
    calls = [];
    programVersion = {
      findFirst: vi
        .fn()
        .mockImplementation(
          ({ where }: { where: { id: string; correctionOfId?: string } }) =>
            Promise.resolve(
              where.correctionOfId
                ? {
                    id: 'd1',
                    programId: 'p1',
                    status: 'DRAFT',
                    correctionOfId: 'v1',
                  }
                : { ...original, id: where.id },
            ),
        ),
      findUnique: vi
        .fn()
        .mockImplementation(({ where }) =>
          Promise.resolve(where.id ? original : null),
        ),
      findMany: vi
        .fn()
        .mockResolvedValue([
          { versionNumber: '1.0' },
          { versionNumber: '1.9' },
          { versionNumber: '2.0' },
          { versionNumber: null },
        ]),
      create: vi.fn().mockResolvedValue({ id: 'd1' }),
      update: vi.fn((args: { data: { status: string } }) => {
        calls.push(`original:${args.data.status}`);
        return Promise.resolve({});
      }),
      delete: vi.fn().mockResolvedValue({}),
    };
    cohortVersion = {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      update: vi.fn().mockResolvedValue({ statusRevision: 2 }),
    };
    program = { update: vi.fn().mockResolvedValue({}) };
    major = { findUnique: vi.fn().mockResolvedValue({ id: 'm2' }) };
    programTrack = { findMany: vi.fn().mockResolvedValue([]) };
    copier = { copy: vi.fn().mockResolvedValue(undefined) };
    publisher = {
      promote: vi.fn(() => {
        calls.push('promote');
        return Promise.resolve({ id: 'd1', status: 'ACTIVE' });
      }),
    };
    activator = { activate: vi.fn().mockResolvedValue(true) };
    consistency = { assertPasses: vi.fn().mockResolvedValue(undefined) };
    history = { detail: vi.fn().mockResolvedValue({ id: 'd1' }) };
    semester = {
      findUnique: vi
        .fn()
        .mockResolvedValue({ id: 'sem', startDate: new Date('2026-09-07') }),
    };
    const db = {
      cohort: {
        findMany: vi.fn().mockResolvedValue([{ id: 'k', intakeYear: 2025 }]),
      },
      cohortVersionEvent: { createMany: vi.fn() },
      programVersion,
      cohortVersion,
      program,
      major,
      programTrack,
      curriculumItem: { findMany: vi.fn().mockResolvedValue([]) },
      syllabus: { findMany: vi.fn().mockResolvedValue([]) },
      semester,
      $queryRaw: vi.fn().mockResolvedValue([]),
      $executeRaw: vi.fn().mockResolvedValue(0),
    };
    const prisma = {
      ...db,
      $transaction: vi.fn((run: (tx: unknown) => unknown) => run(db)),
    };
    service = new CorrectionsService(
      prisma as unknown as PrismaService,
      copier as unknown as VersionContentCopier,
      publisher as unknown as VersionPublisher,
      activator as unknown as VersionActivator,
      consistency as unknown as ConsistencyChecker,
      history as unknown as VersionHistoryReader,
    );
  });

  describe('create', () => {
    it('copies an Active or Pending version into a Draft that remembers what it corrects', async () => {
      await service.create('p1', 'v1', R1);

      expect(programVersion.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          programId: 'p1',
          status: 'DRAFT',
          correctionOfId: 'v1',
          programName: 'CT',
        }),
        select: { id: true },
      });
      expect(copier.copy).toHaveBeenCalledWith(expect.anything(), 'v1', 'd1');
      expect(history.detail).toHaveBeenCalledWith('p1', 'd1', R1);
    });

    it('returns the correction Draft already open instead of making a second one', async () => {
      programVersion.findUnique.mockResolvedValue({
        id: 'open',
        status: 'DRAFT',
      });

      await service.create('p1', 'v1', R1);

      expect(programVersion.create).not.toHaveBeenCalled();
      expect(history.detail).toHaveBeenCalledWith('p1', 'open', R1);
    });

    it('refuses a version already corrected, a Historical or a Draft one, and a stranger to the program', async () => {
      programVersion.findUnique.mockResolvedValue({
        id: 'done',
        status: 'ACTIVE',
      });
      await expect(service.create('p1', 'v1', R1)).rejects.toMatchObject({
        code: 'VERSION_NOT_CORRECTABLE',
      });
      programVersion.findUnique.mockResolvedValue(null);
      for (const status of ['HISTORICAL', 'DRAFT']) {
        programVersion.findFirst.mockResolvedValue({ ...original, status });
        await expect(service.create('p1', 'v1', R1)).rejects.toMatchObject({
          code: 'VERSION_NOT_CORRECTABLE',
        });
      }
      programVersion.findFirst.mockResolvedValue(null);
      await expect(service.create('p1', 'v1', R1)).rejects.toMatchObject({
        code: 'PROGRAM_VERSION_NOT_FOUND',
      });
    });

    it('ignores disabled links and permits correction for a historical version with active cohort links', async () => {
      programVersion.findFirst.mockResolvedValue({
        ...original,
        status: 'HISTORICAL',
      });
      await expect(service.create('p1', 'v1', R1)).rejects.toMatchObject({
        code: 'VERSION_NOT_CORRECTABLE',
      });
      expect(cohortVersion.count).toHaveBeenCalledWith({
        where: { programVersionId: 'v1', disabledAt: null },
      });
      cohortVersion.count.mockResolvedValue(1);
      await service.create('p1', 'v1', R1);
      expect(programVersion.create).toHaveBeenCalledTimes(1);
    });

    it('is for R1 only', async () => {
      await expect(service.create('p1', 'v1', R3)).rejects.toMatchObject({
        code: 'PERMISSION_DENIED',
      });
    });
  });

  describe('issue', () => {
    it('numbers the correction above the highest minor of the major, numerically, and keeps the decision and semester', async () => {
      await service.issue('p1', 'v1', 'd1', { reason: 'Sai mã học phần' }, R1);

      expect(publisher.promote).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          versionId: 'd1',
          versionNumber: '1.10',
          decisionNumber: 'QD-1',
          signedDate: original.signedDate,
          effectiveSemesterId: 'sem',
          statusOverride: 'ACTIVE',
          previousVersionId: 'v1',
          correctionOfId: 'v1',
          correctionReason: 'Sai mã học phần',
          originRequestId: 'req',
          cohortIds: [],
        }),
      );
    });

    it('retires the corrected version before the correction takes its status', async () => {
      await service.issue('p1', 'v1', 'd1', { reason: 'x' }, R1);

      expect(calls).toEqual(['original:HISTORICAL', 'promote']);
    });

    it('moves the cohorts by default and leaves them when asked to', async () => {
      cohortVersion.findMany.mockResolvedValue([
        {
          id: 'a',
          cohortId: 'k',
          programVersionId: 'v1',
          fromSemesterId: 'sem',
          statusRevision: 0,
        },
      ]);
      await service.issue('p1', 'v1', 'd1', { reason: 'x' }, R1);
      expect(cohortVersion.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ programVersionId: 'd1' }),
        }),
      );
      cohortVersion.update.mockClear();
      await service.issue(
        'p1',
        'v1',
        'd1',
        { reason: 'x', moveCohorts: false },
        R1,
      );
      expect(cohortVersion.update).not.toHaveBeenCalled();
    });

    it('keeps a Pending correction Pending and activates it at once only if its semester has begun', async () => {
      programVersion.findFirst.mockImplementation(
        ({ where }: { where: { correctionOfId?: string } }) =>
          Promise.resolve(
            where.correctionOfId
              ? {
                  id: 'd1',
                  programId: 'p1',
                  status: 'DRAFT',
                  correctionOfId: 'v1',
                }
              : { ...original, status: 'PENDING' },
          ),
      );
      publisher.promote.mockResolvedValue({ id: 'd1', status: 'PENDING' });

      await service.issue('p1', 'v1', 'd1', { reason: 'x' }, R1);

      expect(publisher.promote.mock.calls[0][1].statusOverride).toBe('PENDING');
      expect(activator.activate).toHaveBeenCalledWith(expect.anything(), 'd1');
    });

    it('issues a pending correction in a new future semester after checking the base', async () => {
      programVersion.findUnique.mockResolvedValueOnce({
        ...original,
        originRequestId: null,
      });
      programVersion.findFirst
        .mockResolvedValueOnce({
          ...original,
          originRequestId: null,
          status: 'PENDING',
        })
        .mockResolvedValueOnce({ id: 'd1', status: 'DRAFT' });
      programVersion.findUniqueOrThrow = vi
        .fn()
        .mockResolvedValue({ previousVersion: null, nextVersions: [] });
      semester.findUnique.mockResolvedValue({
        id: 'new',
        startDate: new Date('2099-01-01'),
      });
      await service.issue(
        'p1',
        'v1',
        'd1',
        { reason: 'x', effectiveSemesterId: 'new' },
        R1,
      );
      expect(publisher.promote).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          effectiveSemesterId: 'new',
          statusOverride: 'PENDING',
        }),
      );
    });
    it('rejects changing the semester of an active version', async () => {
      await expect(
        service.issue(
          'p1',
          'v1',
          'd1',
          { reason: 'x', effectiveSemesterId: 'new' },
          R1,
        ),
      ).rejects.toMatchObject({ code: 'RELEASE_NOT_PENDING' });
      expect(publisher.promote).not.toHaveBeenCalled();
    });
    it('does not run the activator for an Active correction', async () => {
      await service.issue('p1', 'v1', 'd1', { reason: 'x' }, R1);

      expect(activator.activate).not.toHaveBeenCalled();
    });

    it.each([
      ['ACTIVE', 'M', 0],
      ['ACTIVE', 'M2', 1],
      ['PENDING', 'M2', 0],
      ['HISTORICAL', 'M2', 0],
    ] as const)(
      'syncs the catalog only for a changed active major (%s, %s)',
      async (status, majorCode, updates) => {
        programVersion.findFirst
          .mockResolvedValueOnce({ ...original, status })
          .mockResolvedValueOnce({ id: 'd1', status: 'DRAFT' })
          .mockResolvedValueOnce({ id: 'current' });
        cohortVersion.count.mockResolvedValue(1);
        programVersion.findUnique
          .mockResolvedValueOnce(original)
          .mockResolvedValueOnce(original);
        publisher.promote.mockResolvedValue({
          id: 'd1',
          programId: 'p1',
          status,
          majorCode,
          correctionOfId: 'v1',
          previousVersionId: 'v1',
        });
        await service.issue(
          'p1',
          'v1',
          'd1',
          { reason: 'Đính chính ngành' },
          R1,
        );
        expect(major.findUnique).toHaveBeenCalledTimes(updates);
        expect(program.update).toHaveBeenCalledTimes(updates);
        if (updates)
          expect(program.update).toHaveBeenCalledWith({
            where: { id: 'p1' },
            data: { majorId: 'm2' },
          });
      },
    );

    it("refuses a correction Draft that is not this version's, writing nothing", async () => {
      programVersion.findFirst.mockImplementation(
        ({ where }: { where: { correctionOfId?: string } }) =>
          Promise.resolve(where.correctionOfId ? null : original),
      );

      await expect(
        service.issue('p1', 'v1', 'other', { reason: 'x' }, R1),
      ).rejects.toMatchObject({ code: 'CORRECTION_NOT_FOUND' });
      expect(publisher.promote).not.toHaveBeenCalled();
      expect(calls).toEqual([]);
    });

    it('checks consistency before issuing the correction', async () => {
      await service.issue('p1', 'v1', 'd1', { reason: 'x' }, R1);
      expect(consistency.assertPasses).toHaveBeenCalledWith(
        'd1',
        expect.anything(),
      );
      expect(publisher.promote).toHaveBeenCalledTimes(1);
    });

    it('is for R1 only', async () => {
      await expect(
        service.issue('p1', 'v1', 'd1', { reason: 'x' }, R3),
      ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    });
  });

  describe('discard', () => {
    it('deletes only an unissued correction Draft', async () => {
      await service.discard('p1', 'v1', 'd1', R1);
      expect(programVersion.delete).toHaveBeenCalledWith({
        where: { id: 'd1' },
      });

      programVersion.delete.mockClear();
      programVersion.findFirst.mockResolvedValue(null);
      await expect(service.discard('p1', 'v1', 'd1', R1)).rejects.toMatchObject(
        {
          code: 'CORRECTION_NOT_FOUND',
        },
      );
      expect(programVersion.delete).not.toHaveBeenCalled();
    });
  });
});
