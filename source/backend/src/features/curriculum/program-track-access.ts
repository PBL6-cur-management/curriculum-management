import { HttpStatus } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppException } from '../../shared/exception/app.exception.js';

export const TRACK_ERRORS = {
  TRACK_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    code: 'TRACK_NOT_FOUND',
    message: 'Không tìm thấy chuyên ngành / định hướng trong phiên bản này.',
  },
  TRACK_CODE_TAKEN: {
    status: HttpStatus.CONFLICT,
    code: 'TRACK_CODE_TAKEN',
    message: 'Mã định hướng đã tồn tại trong phiên bản CTĐT này.',
  },
  TRACK_IN_USE_BY_STUDENTS: {
    status: HttpStatus.CONFLICT,
    code: 'TRACK_IN_USE_BY_STUDENTS',
    message: 'Không thể xóa định hướng đang có sinh viên theo học.',
  },
  TRACK_COMMON_CORE_CONFLICT: {
    status: HttpStatus.CONFLICT,
    code: 'TRACK_COMMON_CORE_CONFLICT',
    message: 'Không thể chuyển học phần về khung chung vì học phần đã tồn tại.',
  },
  TRACK_COMPULSORY_CREDITS_EXCEEDED: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'TRACK_COMPULSORY_CREDITS_EXCEEDED',
    message: 'Số tín chỉ bắt buộc của chuyên ngành vượt quá định mức.',
  },
} as const;

export async function assertTrackInVersion(
  tx: Prisma.TransactionClient,
  trackId: string | null,
  versionId: string,
): Promise<void> {
  if (trackId === null) return;
  const track = await tx.programTrack.findFirst({
    where: { id: trackId, versionId },
    select: { id: true },
  });
  if (!track) throw new AppException(TRACK_ERRORS.TRACK_NOT_FOUND);
}
