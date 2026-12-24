import type { ChangeRequestType } from '../api/changeRequests';

export const COURSE_CHANGE_NOTICE =
  'Các phiên bản CTĐT đã ban hành giữ nguyên tên học phần, số tín chỉ và điều kiện tiên quyết. Thay đổi sẽ được cập nhật trong phiên bản sau. Quan hệ thay thế được cập nhật trực tiếp trong danh mục học phần.';

// Course fields and relations travel in COURSE_RELATION requests; no separate course-field type exists.
export const COURSE_CHANGE_TYPES: readonly ChangeRequestType[] = [
  'COURSE_RELATION',
];
