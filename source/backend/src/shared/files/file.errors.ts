import { HttpStatus } from '@nestjs/common';
import type { ErrorDefinition } from '../exception/error-definition.js';

export const FILE_ERRORS = {
  FILE_MISSING: {
    status: HttpStatus.NOT_FOUND,
    code: 'FILE_MISSING',
    message: 'Không tìm thấy tệp trên máy chủ. Hãy báo quản trị viên hệ thống.',
  },
  FILE_READ_FAILED: {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    code: 'FILE_READ_FAILED',
    message: 'Không thể đọc tệp đính kèm. Vui lòng thử lại sau.',
  },
} as const satisfies Record<string, ErrorDefinition>;
