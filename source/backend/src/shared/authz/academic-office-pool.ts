import { HttpStatus } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { activeAcademicOfficeWhere } from '../change-requests/academic-office.js';
import { AppException } from '../exception/app.exception.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { todayDate } from '../time/today.js';

// Serialize revocations, validity changes and account deactivations on the same role row.
export function preserveAcademicOffice<T>(
  prisma: PrismaService,
  change: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Role" WHERE "roleCode" = 'R1' FOR UPDATE`;
    const where = activeAcademicOfficeWhere(todayDate());
    const hasHolder = () =>
      tx.roleAssignment.findFirst({ where, select: { id: true } });
    const before = await hasHolder();
    const result = await change(tx);
    if (before && !(await hasHolder())) {
      throw new AppException({
        status: HttpStatus.CONFLICT,
        code: 'LAST_ACTIVE_R1',
        message:
          'Phải duy trì ít nhất một tài khoản Phòng Đào tạo (R1) đang hoạt động.',
      });
    }
    return result;
  });
}
