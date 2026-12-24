import type { Queue } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import {
  DegreeLevel,
  Prisma,
  ProgramVersionStatus,
} from '../../../generated/prisma/client.js';
import type { AccessContext } from '../../../shared/authz/access-context.js';
import type { FileStorageService } from '../../../shared/files/file-storage.service.js';
import type { PrismaService } from '../../../shared/prisma/prisma.service.js';
import type {
  PublicationSourceReader,
  PublicationVersion,
} from '../publication-source.reader.js';
import {
  ProgramPdfExportsService,
  snapshotOf,
  type PdfJobData,
} from './program-pdf-exports.service.js';
import { programPdfHtml } from './program-pdf.template.js';

function makeVersion(
  status: ProgramVersionStatus = ProgramVersionStatus.ACTIVE,
): PublicationVersion {
  return {
    id: 'ver-1',
    program: { id: 'prog-1', programCode: 'CNTT-THS', facultyId: 'fac-1' },
    programName: 'Khoa học máy tính',
    majorCode: '8480101',
    majorName: 'Khoa học máy tính',
    versionNumber: '1.0',
    status,
    semesterCount: 4,
    totalCredits: new Prisma.Decimal(60),
    compulsoryCredits: new Prisma.Decimal(45),
    electiveCredits: new Prisma.Decimal(15),
    decisionNumber: '1234/QĐ-ĐHBK',
    signedDate: new Date('2026-08-01T00:00:00.000Z'),
    effectiveSemester: { semesterCode: '2610' },
    electiveGroups: [],
    plos: [],
    curriculumItems: [],
  } as unknown as PublicationVersion;
}

describe('ProgramPdfExportsService & snapshotOf', () => {
  it.each([null, '1234/QĐ-ĐHBK'])(
    'prints the approval date and optional approval reference %s (UAT2-06)',
    (decisionNumber) => {
      const version = { ...makeVersion(), decisionNumber };
      const html = programPdfHtml(
        snapshotOf(version, DegreeLevel.MASTER, new Date()),
      );
      expect(html).toContain('<th>Ngày phê duyệt</th><td>2026-08-01</td>');
      expect(html).toContain(
        `<th>Văn bản phê duyệt</th><td>${decisionNumber ?? 'Chưa có'}</td>`,
      );
    },
  );

  it('maps MASTER and DOCTORATE degree labels and renders ACTIVE status as Mới nhất', () => {
    const now = new Date('2026-11-28T04:00:00.000Z');
    const masterSnap = snapshotOf(makeVersion(), DegreeLevel.MASTER, now);
    expect(masterSnap.degreeLevel).toBe('Thạc sĩ');
    expect(masterSnap.statusLabel).toBe('Mới nhất');

    const doctorateSnap = snapshotOf(
      makeVersion(),
      DegreeLevel.DOCTORATE,
      now,
      ['K2025', 'K2026'],
    );
    expect(doctorateSnap.degreeLevel).toBe('Tiến sĩ');
    expect(doctorateSnap.statusLabel).toBe(
      'Mới nhất (Khóa áp dụng: K2025, K2026)',
    );
  });

  it('excludes disabled links from embedded PDF snapshot data', () => {
    const version = {
      ...makeVersion(),
      cohortVersions: [
        { cohort: { cohortCode: 'K2024' }, disabledAt: new Date() },
        { cohort: { cohortCode: 'K2025' }, disabledAt: null },
      ],
    };
    expect(
      snapshotOf(version, DegreeLevel.MASTER, new Date()).statusLabel,
    ).toBe('Mới nhất (Khóa áp dụng: K2025)');
  });

  it('separates common and track offerings and calculates each group minimum once', () => {
    const version = makeVersion();
    version.tracks = ['a', 'b'].map((id) => ({
      id,
      trackCode: id,
      trackName: id,
    }));
    version.curriculumItems = [null, 'a', 'a', 'a', 'b'].map(
      (trackId, index) => ({
        trackId,
        plannedSemester: index === 3 ? 2 : 1,
        isElective: index === 2 || index === 3,
        electiveGroupId: index === 2 || index === 3 ? 'g' : null,
        course: {
          courseCode: 'HP',
          courseName: 'Tên',
          credits: new Prisma.Decimal(3),
        },
      }),
    ) as PublicationVersion['curriculumItems'];
    version.electiveGroups = [
      {
        id: 'g',
        trackId: 'a',
        groupCode: 'E',
        groupName: 'Nhóm',
        minCourses: 2,
        minCredits: new Prisma.Decimal(3),
      },
    ] as PublicationVersion['electiveGroups'];
    const snap = snapshotOf(version, 'MASTER', new Date());
    expect(snap.semesters).toMatchObject([
      { track: null, semester: 1, credits: '3', electiveOffered: '0' },
      { track: 'a – a', semester: 1, credits: '3', electiveOffered: '3' },
      { track: 'a – a', semester: 2, credits: '0', electiveOffered: '3' },
      { track: 'b – b', semester: 1, credits: '3', electiveOffered: '0' },
    ]);
    expect(snap.electiveGroups).toMatchObject([
      { track: 'a – a', requiredCredits: '6' },
    ]);
    expect(programPdfHtml(snap)).toContain('Định hướng a – a');
  });
  it.each(['getJob', 'getState'])(
    'returns a controlled queue error when %s fails',
    async (operation) => {
      const fail = vi.fn().mockRejectedValue(new Error('Redis'));
      const getJob =
        operation === 'getJob'
          ? fail
          : vi
              .fn()
              .mockResolvedValue({ data: { ownerId: 'u' }, getState: fail });
      const service = new ProgramPdfExportsService(
        { getJob } as never,
        {} as never,
        {} as never,
        {} as never,
      );
      await expect(
        service.status({ userId: 'u' } as AccessContext, 'id'),
      ).rejects.toMatchObject({ code: 'PDF_QUEUE_UNAVAILABLE', status: 503 });
    },
  );
  it.each([
    ['ENOENT', 'PDF_FILE_MISSING'],
    ['FILE_MISSING', 'PDF_FILE_MISSING'],
    ['EACCES', 'PDF_READ_UNAVAILABLE'],
  ])('distinguishes storage error %s from expiry', async (code, expected) => {
    const queue = {
      getJob: vi.fn().mockResolvedValue({
        data: { ownerId: 'u', programId: 'p' },
        getState: vi.fn().mockResolvedValue('completed'),
        finishedOn: Date.now(),
      }),
    };
    const prisma = {
      program: {
        findUnique: vi.fn().mockResolvedValue({ id: 'p', facultyId: 'f' }),
      },
    };
    const service = new ProgramPdfExportsService(
      queue as never,
      prisma as never,
      {} as never,
      { open: vi.fn().mockRejectedValue({ code }) } as never,
    );
    await expect(
      service.file({ userId: 'u', modeFor: () => 'DIRECT' } as never, 'id'),
    ).rejects.toMatchObject({ code: expected });
  });
  it('includes assigned cohorts when queuing a PDF export job', async () => {
    let queuedData: PdfJobData | undefined;
    const queue = {
      add: vi.fn(async (_name: string, data: PdfJobData) => {
        queuedData = data;
        return {
          id: data.exportId,
          data,
          getState: async () => 'waiting',
        };
      }),
      getJobs: vi.fn().mockResolvedValue([]),
    } as unknown as Queue<PdfJobData>;
    const findCohorts = vi
      .fn()
      .mockResolvedValue([
        { cohort: { cohortCode: 'K2024' } },
        { cohort: { cohortCode: 'K2025' } },
      ]);
    const prisma = {
      program: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ degreeLevel: DegreeLevel.MASTER }),
      },
      cohortVersion: { findMany: findCohorts },
    } as unknown as PrismaService;
    const source = {
      read: vi.fn().mockResolvedValue(makeVersion(ProgramVersionStatus.ACTIVE)),
    } as unknown as PublicationSourceReader;
    const files = {} as FileStorageService;

    const service = new ProgramPdfExportsService(queue, prisma, source, files);
    const exported = await service.create(
      { userId: 'user-1' } as AccessContext,
      'prog-1',
      'ver-1',
    );

    expect(exported.state).toBe('QUEUED');
    expect(findCohorts).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { programVersionId: 'ver-1', disabledAt: null },
      }),
    );
    expect(queuedData?.snapshot.degreeLevel).toBe('Thạc sĩ');
    expect(queuedData?.snapshot.statusLabel).toBe(
      'Mới nhất (Khóa áp dụng: K2024, K2025)',
    );
  });
});
