import type request from 'supertest';
import ExcelJS from 'exceljs';
import { ProgramVersionStatus } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/shared/prisma/prisma.service.js';
import { createAccount, loginAgent } from './fixtures/accounts.js';
import { createProgram } from './fixtures/programs.js';
import {
  releasedProgramHarness,
  seedReleasedProgramFixture,
  type ReleasedProgramFixture,
} from './fixtures/released-program.js';

const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// Collects an xlsx body as bytes (supertest would otherwise try to read it as text).
function bytes(call: request.Test) {
  return call.buffer(true).parse((stream, callback) => {
    const chunks: Buffer[] = [];
    stream.on('data', (chunk: Buffer) => chunks.push(chunk));
    stream.on('error', callback);
    stream.on('end', () => callback(null, Buffer.concat(chunks)));
  });
}

async function sheetNames(body: Buffer) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(body as unknown as ArrayBuffer);
  return book.worksheets.map((sheet) => sheet.name);
}

describe('Accreditation reports (F-23)', () => {
  const harness = releasedProgramHarness();
  let left: ReleasedProgramFixture;
  let right: ReleasedProgramFixture;

  beforeAll(async () => {
    left = await seedReleasedProgramFixture(harness.app, harness.office);
    right = await seedReleasedProgramFixture(harness.app, harness.office);
  });

  it('compares two versions of the same program and exports the same split (US-105)', async () => {
    const prisma = harness.app.get(PrismaService);
    const secondVersion = await prisma.programVersion.create({
      data: {
        programId: left.programId,
        programName: 'Chương trình phiên bản 2',
        majorCode: 'M01',
        majorName: 'Ngành mẫu',
        semesterCount: 8,
        totalCredits: '9',
        compulsoryCredits: '3',
        electiveCredits: '6',
        status: ProgramVersionStatus.DRAFT,
      },
    });
    const query = {
      leftVersionId: left.versionId,
      rightVersionId: secondVersion.id,
    };
    const res = await harness.office
      .get('/api/reports/program-comparison')
      .query(query)
      .expect(200);
    expect(res.body.summary).toMatchObject({
      sharedCount: 0,
      leftOnlyCount: 4,
      rightOnlyCount: 0,
    });
    await harness.office
      .get('/api/reports/program-comparison')
      .query({ leftVersionId: left.versionId, rightVersionId: right.versionId })
      .expect(400)
      .expect((r) => expect(r.body.code).toBe('REPORT_DIFFERENT_PROGRAM'));
    await harness.office
      .get('/api/reports/program-comparison')
      .query({ leftVersionId: left.versionId, rightVersionId: left.versionId })
      .expect(400)
      .expect((r) => expect(r.body.code).toBe('REPORT_SAME_VERSION'));
    const file = await bytes(
      harness.office.get('/api/reports/program-comparison/export').query(query),
    )
      .expect(200)
      .expect('Content-Type', XLSX);
    expect(await sheetNames(file.body as Buffer)).toEqual([
      'TomTat',
      'HocPhanChung',
      'TuongDuong',
      'RiengTrai',
      'RiengPhai',
    ]);
  });

  it('distributes every credit once and keeps elective minimums apart (US-106, BR-04)', async () => {
    const res = await harness.office
      .get('/api/reports/credit-distribution')
      .query({ versionId: left.versionId })
      .expect(200);
    expect(res.body.totals).toMatchObject({
      compulsory: '3',
      electiveOffered: '6',
      allRows: '9',
      required: '9',
      requiredIsPartial: false,
    });
    for (const table of ['byBlock', 'bySemester', 'byCourseType'] as const)
      expect(
        (res.body[table] as { total: string }[]).reduce(
          (total, row) => total + Number(row.total),
          0,
        ),
      ).toBe(9);
    expect(res.body.electiveGroups[0]).toMatchObject({
      groupCode: 'TC',
      minCredits: '6',
    });
  });

  it('exports matrices, and builds the accreditation dossier (US-107, US-108)', async () => {
    const matrices = await bytes(
      harness.office.get(
        `/api/reports/versions/${left.versionId}/matrices/export`,
      ),
    ).expect(200);
    expect(await sheetNames(matrices.body as Buffer)).toEqual([
      'HocPhan_PLO',
      'CLO_PLO',
    ]);
    const dossier = await bytes(
      harness.office.get(
        `/api/reports/versions/${left.versionId}/accreditation/export`,
      ),
    ).expect(200);
    expect(await sheetNames(dossier.body as Buffer)).toEqual([
      'ThongTin',
      'KhungCTDT',
      'PLO',
      'HocPhan_PLO',
      'CLO_PLO',
      'TongHop',
      'KhoiKienThuc',
      'HocKy',
      'LoaiHocPhan',
      'NhomTuChon',
      'DeCuong',
      'DanhGia',
      'LoHong',
    ]);
  });

  it('exports draft matrices and refuses dossiers for drafts or empty issued curricula', async () => {
    const draft = await createProgram(harness.app, {
      programCode: 'REPORT-DRAFT',
    });
    const issued = await createProgram(harness.app, {
      programCode: 'REPORT-EMPTY',
      versionNumber: '1.0',
      versionStatus: 'ACTIVE',
    });
    const draftPath = `/api/reports/versions/${draft.versions[0].id}`;
    await bytes(harness.office.get(`${draftPath}/matrices/export`))
      .expect(200)
      .expect('Content-Type', XLSX);
    await harness.office
      .get(`${draftPath}/accreditation/export`)
      .expect(409)
      .expect((r) => expect(r.body.code).toBe('REPORT_VERSION_NOT_ISSUED'));
    await harness.office
      .get(
        `/api/reports/versions/${issued.versions[0].id}/accreditation/export`,
      )
      .expect(409)
      .expect((r) => expect(r.body.code).toBe('REPORT_CURRICULUM_EMPTY'));
  });

  it('labels the credit subtotal as partial in Excel for a course-count group', async () => {
    const fixture = await seedReleasedProgramFixture(harness.app, harness.office, {
      minCredits: null,
      minCourses: 2,
    });
    const query = { versionId: fixture.versionId };
    await harness.office
      .get('/api/reports/credit-distribution')
      .query(query)
      .expect(200)
      .expect((r) => {
        expect(r.body.totals).toMatchObject({
          required: '3',
          requiredIsPartial: true,
        });
        expect(r.body.electiveGroups[0]).toMatchObject({
          minCredits: null,
          minCourses: 2,
        });
      });
    const file = await bytes(
      harness.office
        .get('/api/reports/credit-distribution/export')
        .query(query),
    ).expect(200);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(file.body as ArrayBuffer);
    expect(book.getWorksheet('TongHop')?.getCell('A5').value).toBe(
      'Yêu cầu tốt nghiệp (phần tính được theo tín chỉ)',
    );
    expect(book.getWorksheet('NhomTuChon')?.getCell('D2').value).toBe(2);
  });

  it('counts proposals in the interval and rejects a reversed interval (US-109)', async () => {
    const res = await harness.office
      .get('/api/reports/change-request-statistics')
      .query({ from: '2000-01-01', to: '2100-12-31' })
      .expect(200);
    expect(res.body).toMatchObject({ scoped: false });
    expect(res.body.levels).toEqual(
      [1, 2, 3, 4].map((approvalLevel) => ({
        approvalLevel,
        visitCount: 0,
        averageHours: null,
      })),
    );
    await harness.office
      .get('/api/reports/change-request-statistics')
      .query({ from: '2026-02-01', to: '2026-01-01' })
      .expect(400)
      .expect((r) => expect(r.body.code).toBe('REPORT_INTERVAL_INVALID'));
  });

  it('keeps reports to the roles that hold them', async () => {
    const lecturer = await loginAgent(
      harness.app,
      await createAccount(harness.app, 'reportlecturer', 'R5'),
    );
    await lecturer
      .get('/api/reports/credit-distribution')
      .query({ versionId: left.versionId })
      .expect(403);
    await lecturer
      .get(`/api/reports/versions/${left.versionId}/matrices/export`)
      .expect(403);
    await lecturer
      .get('/api/reports/change-request-statistics')
      .query({ from: '2026-01-01', to: '2026-01-31' })
      .expect(403);
  });
});
