import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import type {
  ReportSourceReader,
  ReportVersion,
} from './report-source.reader.js';
import { ReportWorkbooksService } from './report-workbooks.service.js';

const D = (value: number) => new Prisma.Decimal(value);

function version(
  id: string,
  programId: string,
  versionNumber: string,
): ReportVersion {
  return {
    id,
    programId,
    programCode: 'CNTT',
    programName: 'Công nghệ thông tin',
    versionNumber,
    status: 'ACTIVE',
    decisionNumber: null,
    publishedAt: null,
    majorCode: '7480201',
    majorName: 'Công nghệ thông tin',
    semesterCount: 8,
    totalCredits: D(120),
    compulsoryCredits: D(90),
    electiveCredits: D(30),
    items: [],
    electiveGroups: [],
    plos: [],
    cells: [],
    cloLinks: [],
  };
}

describe('ReportWorkbooksService.comparison', () => {
  const access = { userId: 'u1' } as AccessContext;
  const prisma = {} as PrismaService;

  it('compares two different versions of the same program', async () => {
    const v1 = version('v1', 'prog-1', '1.0');
    const v2 = version('v2', 'prog-1', '2.0');
    const source = {
      read: vi.fn().mockResolvedValueOnce(v1).mockResolvedValueOnce(v2),
    } as unknown as ReportSourceReader;
    const service = new ReportWorkbooksService(prisma, source);

    const out = await service.comparison(access, 'v1', 'v2');
    expect(out.left.id).toBe('v1');
    expect(out.right.id).toBe('v2');
    expect(out.result.left.versionNumber).toBe('1.0');
    expect(out.result.right.versionNumber).toBe('2.0');
  });

  it('rejects comparing versions from different programs', async () => {
    const v1 = version('v1', 'prog-1', '1.0');
    const v2 = version('v2', 'prog-2', '1.0');
    const source = {
      read: vi.fn().mockResolvedValueOnce(v1).mockResolvedValueOnce(v2),
    } as unknown as ReportSourceReader;
    const service = new ReportWorkbooksService(prisma, source);

    await expect(service.comparison(access, 'v1', 'v2')).rejects.toMatchObject({
      code: 'REPORT_DIFFERENT_PROGRAM',
    });
  });

  it('rejects comparing the same version with itself', async () => {
    const v1 = version('v1', 'prog-1', '1.0');
    const source = {
      read: vi.fn().mockResolvedValueOnce(v1).mockResolvedValueOnce(v1),
    } as unknown as ReportSourceReader;
    const service = new ReportWorkbooksService(prisma, source);

    await expect(service.comparison(access, 'v1', 'v1')).rejects.toMatchObject({
      code: 'REPORT_SAME_VERSION',
    });
  });
});
