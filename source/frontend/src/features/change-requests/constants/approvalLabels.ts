import type {
  ApprovalAction,
  ApprovalStepKind,
  OverrideAction,
} from '../api/changeRequests';

export const STEP_KIND_LABELS: Record<ApprovalStepKind, string> = {
  NORMAL: '',
  SKIPPED: 'Bỏ qua',
  OVERRIDE: 'Phòng Đào tạo và Bảo đảm chất lượng duyệt thay',
  DELEGATED: 'Được ủy quyền',
};

export const OVERRIDE_ACTION_LABELS: Record<OverrideAction, string> = {
  APPROVE: 'Đồng ý thay',
  RETURN: 'Trả lại thay',
  REJECT: 'Từ chối thay',
};

export const DECISION_TITLES = {
  RETURN: 'Trả lại đề xuất',
  REJECT: 'Từ chối đề xuất',
} as const;

export const STEP_COLORS: Record<ApprovalAction, string> = {
  PENDING: 'default',
  APPROVE: 'success',
  RETURN: 'warning',
  REJECT: 'error',
};

export const APPROVE_CONFIRM = 'Đồng ý đề xuất này?';
export const OVERRIDE_NOTE =
  'Phòng Đào tạo và Bảo đảm chất lượng quyết định thay cho người duyệt của cấp hiện tại; lịch sử ghi rõ người được thay.';
export const DEAD_STEP_LABEL = 'không còn hiệu lực';
export const NO_QUEUE =
  'Không có đề xuất nào chờ bạn duyệt. Đề xuất mới gửi tới bạn sẽ hiện ở đây và trong Thông báo.';

export const FINAL_APPROVAL_BUTTON = 'Phê duyệt cuối';
export const FINAL_APPROVAL_TITLE = 'Phê duyệt cuối và ban hành';
export const FINAL_APPROVE_CONFIRM_TITLE = 'Chấp thuận và ban hành?';
export const FINAL_APPROVE_CONFIRM_BODY =
  'Sau khi duyệt, phiên bản mới (hoặc thay đổi học phần) sẽ được ban hành chính thức theo ngày ký, số quyết định (nếu có) và học kỳ hiệu lực đã chọn. Thao tác không thể hoàn tác.';
export const STALE_NOTE =
  'CTĐT hoặc đề cương gốc đã có phiên bản mới hơn sau khi đề xuất được soạn. Hãy trả lại đề xuất để người soạn cập nhật trên dữ liệu mới nhất.';
export const FINAL_KIND_LABELS = {
  PROGRAM_VERSION: 'Ban hành phiên bản mới cho chương trình đào tạo',
  SYLLABUS:
    'Ban hành đề cương mới và tự động nâng phiên bản phụ cho các CTĐT đang sử dụng học phần này',
  AUTHORED:
    'Cập nhật thông tin / quan hệ học phần và tự động nâng phiên bản phụ cho các CTĐT đang sử dụng học phần này',
  AUTHORED_NO_PROGRAMS:
    'Cập nhật trực tiếp thông tin / quan hệ học phần (hiện chưa có CTĐT nào sử dụng)',
} as const;
