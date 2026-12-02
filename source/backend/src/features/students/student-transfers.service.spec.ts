import { describe, expect, it, vi } from 'vitest';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { AppException } from '../../shared/exception/app.exception.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import { STUDENT_ERRORS } from '../../shared/students/student.errors.js';
import * as transferMod from '../../shared/students/enrollment-transfer.js';
import { StudentTransfersService } from './student-transfers.service.js';

describe('StudentTransfersService.bulkTransfer', () => {
  const grant = { mode: 'DIRECT', scope: 'ALL' };
  const access = {
    userId: 'actor-1',
    has: (code: string) => code === PERMISSIONS.VERSION_ASSIGN_COHORT,
    assignments: [
      {
        roleCode: 'R1',
        permissions: new Map([[PERMISSIONS.VERSION_ASSIGN_COHORT, grant]]),
        scope: { all: true },
      },
    ],
  } as unknown as AccessContext;

  it('fails duplicate-version students gracefully without blocking other students in the batch', async () => {
    const prisma = {
      student: {
        findMany: vi.fn().mockResolvedValue([
          { id: 's1', studentCode: '102210001' },
          { id: 's2', studentCode: '102210002' },
        ]),
      },
      $transaction: vi.fn((fn: (tx: unknown) => Promise<unknown>) => fn({})),
    } as unknown as PrismaService;

    const spy = vi
      .spyOn(transferMod, 'transferPrimaryEnrollment')
      .mockRejectedValueOnce(
        new AppException(STUDENT_ERRORS.ALREADY_IN_TARGET_VERSION),
      )
      .mockResolvedValueOnce('enr-new-2');

    const service = new StudentTransfersService(prisma);
    const result = await service.bulkTransfer(access, {
      studentIds: ['s1', 's2'],
      targetVersionId: 'v2',
      fromSemesterId: 'sem-1',
      basisDecision: 'QĐ 100',
    });

    expect(result).toEqual({
      total: 2,
      succeeded: 1,
      failed: 1,
      results: [
        {
          studentCode: '102210001',
          status: 'FAILED',
          errorMessage: STUDENT_ERRORS.ALREADY_IN_TARGET_VERSION.message,
        },
        {
          studentCode: '102210002',
          status: 'OK',
          newEnrollmentId: 'enr-new-2',
        },
      ],
    });
    spy.mockRestore();
  });
});
