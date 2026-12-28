import type { ChangeRequestType } from '../api/changeRequests';

export const COURSE_CHANGE_NOTICE =
  'Khi phê duyệt cuối, thay đổi sẽ được cập nhật vào danh mục học phần và tự động tạo phiên bản phụ mới cho các CTĐT đang sử dụng học phần này. Các phiên bản lịch sử trước đó vẫn được giữ nguyên.';

// Course fields and relations travel in COURSE_RELATION requests; no separate course-field type exists.
export const COURSE_CHANGE_TYPES: readonly ChangeRequestType[] = [
  'COURSE_RELATION',
];
