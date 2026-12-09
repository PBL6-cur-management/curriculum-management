import type {
  AttachmentFileType,
  Syllabus,
  SyllabusSectionField,
  SyllabusMaterialKind,
} from '../api/syllabi';

export const MATERIAL_KIND_ORDER = [
  'SIGNED_SYLLABUS',
  'TEXTBOOK',
  'LECTURE_SLIDES',
  'OTHER',
] as const satisfies readonly SyllabusMaterialKind[];
export const MATERIAL_KIND_LABELS: Record<SyllabusMaterialKind, string> = {
  SIGNED_SYLLABUS: 'Đề cương đã ký',
  TEXTBOOK: 'Giáo trình',
  LECTURE_SLIDES: 'Slide bài giảng',
  OTHER: 'Tài liệu khác',
};

export const SYLLABUS_STATUS_LABELS: Record<Syllabus['status'], string> = {
  DRAFT: 'Nháp',
  PUBLISHED: 'Ban hành',
  HISTORICAL: 'Lịch sử',
};
export const SYLLABUS_STATUS_COLORS: Record<Syllabus['status'], string> = {
  DRAFT: 'processing',
  PUBLISHED: 'success',
  HISTORICAL: 'default',
};
export const HISTORY_TAB_LABEL = 'Lịch sử phiên bản';
export const NO_HISTORY = 'Chưa có lịch sử phiên bản';
export const ATTACHMENT_TYPE_LABELS: Record<AttachmentFileType, string> = {
  PDF: 'PDF',
  DOCX: 'Word',
  XLSX: 'Excel',
  IMAGE: 'Ảnh',
};
export const SECTION_LABELS: Record<SyllabusSectionField, string> = {
  courseDescription: '9. Mô tả tóm tắt học phần',
  englishDescription: '9. Mô tả tóm tắt học phần (tiếng Anh)',
  objectives: '10. Mục tiêu của học phần',
  studentDuties: '13. Nhiệm vụ của sinh viên',
  teachingMethods: 'Phương pháp giảng dạy (bổ sung — mẫu cũ)',
  assessmentMethods: '14. Mô tả đánh giá học phần',
  primaryReferences: '16.1. Sách, bài giảng, giáo trình chính',
  references: '16.2. Sách, tài liệu tham khảo',
  academicEthics: '17. Đạo đức khoa học',
  otherContent: '20. Nội dung khác (nếu có)',
};
export const DEFAULT_ACADEMIC_ETHICS_HTML =
  '<p>Sinh viên phải tôn trọng giảng viên và sinh viên khác.</p>' +
  '<p>Sinh viên phải thực hiện quy định liêm chính học thuật của Nhà trường.</p>' +
  '<p>Sinh viên phải chấp hành các quy định, nội quy của Nhà trường.</p>';
export const WEEKLY_SECTION_LABEL = '15. Kế hoạch giảng dạy và học';
export const ATTACHMENTS_SECTION_LABEL = 'Tệp đính kèm';
export const NO_SYLLABUS = 'Học phần chưa có đề cương';
export const NOT_TRANSLATED = 'Chưa dịch';
export const EMPTY_SECTION = 'Chưa có nội dung';
export const NO_ATTACHMENTS = 'Chưa có tệp đính kèm';
export const NO_WEEKS = 'Chưa có dòng nội dung theo tuần';
export const LANGUAGE_OPTIONS = [
  { label: 'Tiếng Việt', value: 'vi' },
  { label: 'English', value: 'en' },
] as const;
export type SyllabusLanguage = (typeof LANGUAGE_OPTIONS)[number]['value'];
// Hint for the file picker and the pre-check only; the server decides (extension and file signature).
export const ACCEPTED_EXTENSIONS: Record<
  AttachmentFileType,
  readonly string[]
> = {
  PDF: ['.pdf'],
  DOCX: ['.docx'],
  XLSX: ['.xlsx'],
  IMAGE: ['.png', '.jpg', '.jpeg'],
};

export const CREATE_SYLLABUS = 'Tạo đề cương';
export const EDIT_SYLLABUS = 'Sửa đề cương';
export const EDIT_GRADING = 'Sửa công thức điểm';
export const GRADING_TAB_DISABLED_TOOLTIP =
  'Bạn không có quyền sửa công thức điểm của bản đề cương này.';
export const CONTENT_TAB_DISABLED_TOOLTIP =
  'Bạn không có quyền sửa nội dung bản đề cương này.';
export const LEAVE_TAB_TITLE = 'Có thay đổi chưa lưu';
export const LEAVE_TAB_BODY =
  'Chuyển tab sẽ bỏ các thay đổi chưa lưu ở tab này.';
export const LEAVE_TAB_OK = 'Bỏ thay đổi';
export const LEAVE_TAB_CANCEL = 'Ở lại';
export const SYLLABUS_LINK = 'Đề cương';
export const BACK_TO_COURSE = 'Về học phần';
export const BACK_TO_SYLLABUS = 'Về trang đề cương';
export const NOT_DIRECTLY_EDITABLE =
  'Bản đề cương này không sửa trực tiếp được. Sau khi đề cương đã ban hành, mọi thay đổi đi qua đề xuất thay đổi.';
export const PROGRAMS_USING_NOTICE =
  'Đề cương này dùng chung cho các chương trình sau; thay đổi áp dụng cho tất cả:';
export const SAVE_SECTIONS = 'Lưu nội dung';
export const NOTHING_CHANGED = 'Chưa có thay đổi để lưu.';
export const SAVED = 'Đã lưu.';
export const ATTACHED = 'Đã đính kèm tệp.';
export const UPLOAD_PROMPT =
  'Kéo tệp vào đây hoặc bấm để chọn tệp (bản đề cương đã ký)';
export const ADD_WEEK = 'Thêm tuần';
export const CONTENT_REQUIRED = 'Nội dung tuần không được để trống.';
export const WEEK_LABEL_REQUIRED = 'Nhập nhãn tuần.';
export const WEEK_LABEL_MAX = 50;
export const CLO_SECTION_LABEL = '11. Chuẩn đầu ra của học phần (CLO)';
export const NO_CLOS = 'Chưa có CLO';
export const ADD_CLO = 'Thêm CLO';
export const CLO_CODE_REQUIRED = 'Nhập mã CLO.';
export const CLO_DESCRIPTION_REQUIRED = 'Nhập mô tả CLO.';
export const CLO_CODE_MAX = 20;
export const CLO_TEXT_MAX = 2000;
export const COGNITIVE_LEVEL_MAX = 50;
// Suggestions only (Bloom's levels); the field is free text.
export const COGNITIVE_LEVEL_SUGGESTIONS = [
  'Nhớ',
  'Hiểu',
  'Áp dụng',
  'Phân tích',
  'Đánh giá',
  'Sáng tạo',
] as const;
export const CLO_TAB_DISABLED_TOOLTIP =
  'Bạn không có quyền sửa CLO của bản đề cương này.';
export const WEEKLY_CLO_COLUMN = 'CĐR học phần';
export const cloDeleteConfirm = (
  programs: readonly string[],
  assessmentLinkCount = 0,
) => {
  const consequences = [
    programs.length > 0
      ? `CLO này đang gắn PLO ở chương trình ${programs.join(', ')}`
      : null,
    assessmentLinkCount > 0
      ? `CLO này đang được ${assessmentLinkCount} thành phần đánh giá ánh xạ tới`
      : null,
  ].filter((part): part is string => part !== null);
  return consequences.length === 0
    ? 'Xóa CLO này khỏi đề cương? CLO chưa gắn PLO và chưa ánh xạ thành phần đánh giá nào.'
    : `${consequences.join('; ')}; xóa sẽ xóa các liên kết đó.`;
};
export const EDITOR_TAB_LABELS = {
  content: 'Nội dung',
  weekly: WEEKLY_SECTION_LABEL,
  attachments: ATTACHMENTS_SECTION_LABEL,
  clos: 'CLO',
  formula: 'Công thức điểm',
  mapping: 'Ánh xạ đánh giá–CLO',
} as const;
export const REQUEST_COPY_TAB_LABEL = 'Bản nháp của đề xuất';
