import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../../generated/prisma/client.js';
import { SKIP_REASONS } from '../../shared/change-requests/approval.constants.js';
import { approvalScope, impactRevision } from './final-approval-scope.js';

const request = { id: 'cr', submissionRound: 2 };
const targets = ['B', 'A'].map((id) => ({
  id: 'v' + id,
  programId: id,
  program: { programCode: 'CT-' + id },
}));
const faculty = {
  approvalLevel: 3,
  forFacultyId: 'f',
  action: 'APPROVE',
  isSkipped: false,
};
const director = {
  approvalLevel: 2,
  forProgramId: 'A',
  action: 'APPROVE',
  isSkipped: false,
};
const skip = (approvalLevel: number, skipReason: string) => ({
  approvalLevel,
  isSkipped: true,
  skipReason,
});
function mocks(...steps: unknown[]) {
  const findMany = vi.fn().mockResolvedValue(steps);
  const db = {
    approvalStep: { findMany },
    program: {
      findMany: vi
        .fn()
        .mockResolvedValue(
          targets.map((t) => ({ id: t.programId, facultyId: 'f' })),
        ),
    },
  } as unknown as Prisma.TransactionClient;
  return { db, findMany };
}
describe('scope of final syllabus approval', () => {
  it('binds confirmation to request, round and editions independently of query order', () => {
    const token = impactRevision(request, targets);
    expect(impactRevision(request, targets.toReversed())).toBe(token);
    expect(
      impactRevision({ ...request, submissionRound: 3 }, targets),
    ).not.toBe(token);
    expect(impactRevision({ ...request, id: 'other' }, targets)).not.toBe(
      token,
    );
    expect(
      impactRevision(request, [targets[0], { ...targets[1], id: 'next' }]),
    ).not.toBe(token);
  });
  it('checks each program, all parallel decisions and the current submission round', async () => {
    const { db, findMany } = mocks(
      faculty,
      director,
      { ...director, forProgramId: 'B' },
      { ...director, action: null },
    );
    expect(
      (await approvalScope(db, request, targets)).unreviewedProgramCodes,
    ).toEqual(['CT-A']);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          changeRequestId: 'cr',
          submissionRound: 2,
          approvalLevel: { in: [2, 3] },
        },
      }),
    );
  });
  it('requires faculty approval even with a valid knowledge-block waiver', async () => {
    const waiver = skip(2, SKIP_REASONS.DIRECTOR_EXEMPT);
    expect(
      (await approvalScope(mocks(waiver, faculty).db, request, targets))
        .unreviewedProgramCodes,
    ).toEqual([]);
    expect(
      (
        await approvalScope(
          mocks(waiver, { ...faculty, forFacultyId: 'other' }).db,
          request,
          targets,
        )
      ).unreviewedProgramCodes,
    ).toEqual(['CT-A', 'CT-B']);
  });
  it('only exempts a foreign course when both levels explicitly recorded that reason', async () => {
    const directorSkip = skip(2, SKIP_REASONS.FOREIGN_COURSE);
    expect(
      (
        await approvalScope(
          mocks(directorSkip, skip(3, SKIP_REASONS.FOREIGN_COURSE)).db,
          request,
          targets,
        )
      ).unreviewedProgramCodes,
    ).toEqual([]);
    expect(
      (await approvalScope(mocks(directorSkip, faculty).db, request, targets))
        .unreviewedProgramCodes,
    ).toEqual(['CT-A', 'CT-B']);
  });
  it('accepts a recorded creator skip only for its own program', async () => {
    const { db } = mocks(faculty, {
      ...director,
      ...skip(2, SKIP_REASONS.CREATOR),
      action: null,
    });
    expect(
      (await approvalScope(db, request, targets)).unreviewedProgramCodes,
    ).toEqual(['CT-B']);
  });
  it('does not consider a previous no-program skip to cover newly affected programs', async () => {
    const { db } = mocks(faculty, skip(2, SKIP_REASONS.NO_PROGRAM));
    expect(
      (await approvalScope(db, request, targets)).unreviewedProgramCodes,
    ).toEqual(['CT-A', 'CT-B']);
  });
});
