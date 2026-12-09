import { describe, expect, it, vi } from 'vitest';
import {
  CourseRelationType,
  CourseStatus,
  ProgramStatus,
  ProgramVersionStatus,
} from '../../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CourseUsageReader } from './course-usage.reader.js';

function readerWith(found: { id: string } | null) {
  const findFirst = vi.fn().mockResolvedValue(found);
  const reader = new CourseUsageReader({
    courseRelation: { findFirst },
  } as unknown as PrismaService);
  return { reader, findFirst };
}

describe('CourseUsageReader.hasActiveReplacement', () => {
  it('asks for a REPLACEMENT from the course to an ACTIVE course', async () => {
    const { reader, findFirst } = readerWith({ id: 'relation' });
    await expect(reader.hasActiveReplacement('course')).resolves.toBe(true);
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        sourceCourseId: 'course',
        relationType: CourseRelationType.REPLACEMENT,
        targetCourse: { status: CourseStatus.ACTIVE },
      },
      select: { id: true },
    });
  });

  it('is false when the only replacement is not active (no row matches)', async () => {
    const { reader } = readerWith(null);
    await expect(reader.hasActiveReplacement('course')).resolves.toBe(false);
  });

  it('reads through the given transaction client', async () => {
    const { reader, findFirst } = readerWith(null);
    const inTransaction = vi.fn().mockResolvedValue({ id: 'written' });
    await expect(
      reader.hasActiveReplacement('course', {
        courseRelation: { findFirst: inTransaction },
      } as never),
    ).resolves.toBe(true);
    expect(inTransaction).toHaveBeenCalledOnce();
    expect(findFirst).not.toHaveBeenCalled();
  });
});

function curriculumReader(rows: object[]) {
  const findMany = vi.fn().mockResolvedValue(rows);
  const findFirst = vi.fn().mockResolvedValue(rows[0] ?? null);
  const reader = new CourseUsageReader({
    curriculumItem: { findMany, findFirst },
  } as unknown as PrismaService);
  return { reader, findMany, findFirst };
}

describe('CourseUsageReader.programsUsing', () => {
  it('maps one entry per program version with its planned semester (KB-026)', async () => {
    const program = { id: 'p1', programCode: '1024034' };
    const { reader, findMany } = curriculumReader([
      {
        id: 'item-1',
        isElective: false,
        plannedSemester: 3,
        version: {
          id: 'version-1',
          programName: 'Kỹ thuật máy tính',
          versionNumber: null,
          program,
        },
      },
      {
        id: 'item-2',
        isElective: true,
        plannedSemester: 4,
        version: {
          id: 'version-2',
          programName: 'Kỹ thuật máy tính',
          versionNumber: '1.0',
          program,
        },
      },
    ]);

    await expect(reader.programsUsing('course')).resolves.toEqual([
      {
        curriculumItemId: 'item-1',
        versionId: 'version-1',
        isElective: false,
        programId: 'p1',
        programCode: '1024034',
        programName: 'Kỹ thuật máy tính',
        versionLabel: null,
        plannedSemester: 3,
      },
      {
        curriculumItemId: 'item-2',
        versionId: 'version-2',
        isElective: true,
        programId: 'p1',
        programCode: '1024034',
        programName: 'Kỹ thuật máy tính',
        versionLabel: '1.0',
        plannedSemester: 4,
      },
    ]);
    expect(findMany.mock.calls[0][0].where).toEqual({
      courseId: 'course',
      version: {
        status: { not: ProgramVersionStatus.HISTORICAL },
        sourceRequestId: null,
        program: { status: ProgramStatus.ACTIVE },
      },
    });
  });

  it('is empty when no row matches', async () => {
    const { reader } = curriculumReader([]);
    await expect(reader.programsUsing('course')).resolves.toEqual([]);
  });
});

describe('CourseUsageReader.inReleasedVersion', () => {
  it('looks only at versions that left Draft', async () => {
    const { reader, findMany } = curriculumReader([{ courseId: 'course' }]);
    await expect(reader.inReleasedVersion('course')).resolves.toBe(true);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        courseId: { in: ['course'] },
        version: { status: { not: ProgramVersionStatus.DRAFT } },
      },
      select: { courseId: true },
      distinct: ['courseId'],
    });
  });

  it('is false with only Draft rows (no row matches)', async () => {
    const { reader } = curriculumReader([]);
    await expect(reader.inReleasedVersion('course')).resolves.toBe(false);
  });

  it('batches two courses into one query and returns only the released course', async () => {
    const { reader, findMany } = curriculumReader([{ courseId: 'released' }]);
    expect(await reader.releasedCourseIds(['released', 'draft'])).toEqual(
      new Set(['released']),
    );
    expect(findMany).toHaveBeenCalledOnce();
    expect(findMany.mock.calls[0][0].where.courseId).toEqual({
      in: ['released', 'draft'],
    });
  });

  it('does not query for an empty input', async () => {
    const { reader, findMany } = curriculumReader([]);
    expect(await reader.releasedCourseIds([])).toEqual(new Set());
    expect(findMany).not.toHaveBeenCalled();
  });

  it('reads released ids through the supplied transaction', async () => {
    const { reader, findMany } = curriculumReader([]);
    const query = vi.fn().mockResolvedValue([{ courseId: 'active' }]);
    expect(
      await reader.releasedCourseIds(['active'], {
        curriculumItem: { findMany: query },
      } as never),
    ).toEqual(new Set(['active']));
    expect(findMany).not.toHaveBeenCalled();
    expect(query).toHaveBeenCalledOnce();
  });
});

describe('CourseUsageReader.hasStudyResults', () => {
  it('returns true when academicResult.count > 0 and false when 0', async () => {
    const count = vi.fn().mockResolvedValueOnce(2).mockResolvedValueOnce(0);
    const reader = new CourseUsageReader({
      academicResult: { count },
    } as unknown as PrismaService);

    await expect(reader.hasStudyResults('course-1')).resolves.toBe(true);
    expect(count).toHaveBeenCalledWith({ where: { courseId: 'course-1' } });

    await expect(reader.hasStudyResults('course-2')).resolves.toBe(false);
  });

  it('reads through a supplied transaction client', async () => {
    const count = vi.fn().mockResolvedValue(0);
    const txCount = vi.fn().mockResolvedValue(1);
    const reader = new CourseUsageReader({
      academicResult: { count },
    } as unknown as PrismaService);

    await expect(
      reader.hasStudyResults('course-tx', {
        academicResult: { count: txCount },
      } as never),
    ).resolves.toBe(true);
    expect(txCount).toHaveBeenCalledWith({ where: { courseId: 'course-tx' } });
    expect(count).not.toHaveBeenCalled();
  });
});
