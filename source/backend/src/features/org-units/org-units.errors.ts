import { HttpStatus } from '@nestjs/common';
import type { ErrorDefinition } from '../../shared/exception/error-definition.js';

export const ORG_UNIT_ERRORS = {
  ORG_UNIT_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    code: 'ORG_UNIT_NOT_FOUND',
    message: 'Không tìm thấy đơn vị.',
  },
  UNIT_CODE_TAKEN: {
    status: HttpStatus.CONFLICT,
    code: 'UNIT_CODE_TAKEN',
    message: 'Mã đơn vị đã tồn tại.',
  },
  PARENT_INVALID: {
    status: HttpStatus.BAD_REQUEST,
    code: 'PARENT_INVALID',
    message: 'Đơn vị cha không hợp lệ cho loại đơn vị này.',
  },
  PARENT_CYCLE: {
    status: HttpStatus.BAD_REQUEST,
    code: 'PARENT_CYCLE',
    message:
      'Không thể đặt đơn vị cha là chính nó hoặc đơn vị cấp dưới của nó.',
  },
  PARENT_INACTIVE: {
    status: HttpStatus.CONFLICT,
    code: 'PARENT_INACTIVE',
    message: 'Đơn vị cha đang ngừng hoạt động.',
  },
  ROOT_UNIT_LOCKED: {
    status: HttpStatus.CONFLICT,
    code: 'ROOT_UNIT_LOCKED',
    message: 'Không thể ngừng hoạt động hoặc di chuyển đơn vị gốc.',
  },
  UNIT_HAS_ACTIVE_CHILDREN: {
    status: HttpStatus.CONFLICT,
    code: 'UNIT_HAS_ACTIVE_CHILDREN',
    message: 'Đơn vị còn đơn vị con đang hoạt động.',
  },
  UNIT_HAS_ACTIVE_GROUPS: {
    status: HttpStatus.CONFLICT,
    code: 'UNIT_HAS_ACTIVE_GROUPS',
    message: 'Đơn vị còn nhóm chuyên môn đang sử dụng.',
  },
  MEMBER_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    code: 'MEMBER_NOT_FOUND',
    message: 'Không tìm thấy giảng viên trong đơn vị này.',
  },
  MEMBER_NOT_IN_UNIT: {
    status: HttpStatus.BAD_REQUEST,
    code: 'MEMBER_NOT_IN_UNIT',
    message:
      'Chỉ có thể bổ nhiệm lãnh đạo từ danh sách giảng viên thuộc đơn vị này.',
  },
  MEMBER_IS_ACTIVE_LEADER: {
    status: HttpStatus.CONFLICT,
    code: 'MEMBER_IS_ACTIVE_LEADER',
    message: 'Cần miễn nhiệm vai trò lãnh đạo trước khi gỡ khỏi đơn vị.',
  },
  LEADER_ALREADY_APPOINTED: {
    status: HttpStatus.CONFLICT,
    code: 'LEADER_ALREADY_APPOINTED',
    message: 'Giảng viên này đang là lãnh đạo của đơn vị.',
  },
  LEADER_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    code: 'LEADER_NOT_FOUND',
    message: 'Không tìm thấy phân công lãnh đạo này.',
  },
  MEMBER_INPUT_REQUIRED: {
    status: HttpStatus.BAD_REQUEST,
    code: 'MEMBER_INPUT_REQUIRED',
    message: 'Chọn giảng viên có sẵn hoặc nhập họ tên để tạo mới.',
  },
} as const satisfies Record<string, ErrorDefinition>;
