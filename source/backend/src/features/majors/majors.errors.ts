import { HttpStatus } from '@nestjs/common';

export const MAJOR_ERRORS = {
  MAJOR_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    code: 'MAJOR_NOT_FOUND',
    message: 'Không tìm thấy ngành đào tạo.',
  },
  MAJOR_CODE_TAKEN: {
    status: HttpStatus.CONFLICT,
    code: 'MAJOR_CODE_TAKEN',
    message: 'Mã ngành đã tồn tại trong hệ thống.',
  },
  MAJOR_CODE_PREFIX_MISMATCH: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'MAJOR_CODE_PREFIX_MISMATCH',
    message: 'Mã ngành không khớp với bậc đào tạo đã chọn.',
  },
  MAJOR_CODE_OR_DEGREE_REQUIRED: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'MAJOR_CODE_OR_DEGREE_REQUIRED',
    message:
      'Nhập mã ngành thủ công hoặc chọn bậc đào tạo hợp lệ để hệ thống tự sinh mã.',
  },
  MAJOR_CODE_EXHAUSTED: {
    status: HttpStatus.CONFLICT,
    code: 'MAJOR_CODE_EXHAUSTED',
    message: 'Không thể tự sinh thêm mã ngành mới trong bậc đào tạo này.',
  },
  FACULTY_INVALID: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'MAJOR_FACULTY_INVALID',
    message: 'Khoa quản lý không hợp lệ hoặc đã ngừng hoạt động.',
  },
  STATUS_UNCHANGED: {
    status: HttpStatus.CONFLICT,
    code: 'MAJOR_STATUS_UNCHANGED',
    message: 'Ngành đào tạo đang ở trạng thái này.',
  },
} as const;
