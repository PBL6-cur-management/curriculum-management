import {
  ApartmentOutlined,
  ArrowDownOutlined,
  AuditOutlined,
  BankOutlined,
  CheckCircleOutlined,
  EditOutlined,
  FileProtectOutlined,
  PlusOutlined,
  RollbackOutlined,
  SafetyCertificateOutlined,
  SwapOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { Button, Card, Divider, Flex, Segmented, Tag, Typography } from 'antd';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ROUTES } from '../../../routes';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import {
  REQUEST_STATUS_COLORS,
  REQUEST_STATUS_LABELS,
  type ChangeRequestStatus,
} from '../../../shared/change-requests/requestStatus';
import { PageHeader } from '../../../shared/design-system';
import { palette } from '../../../shared/design-system/tokens';
import styles from './ApprovalWorkflowPage.module.css';

type WorkflowMode = 'COURSE_4_LEVEL' | 'PROGRAM_2_LEVEL' | 'SPECIAL_CASES';

interface WorkflowActionChip {
  label: string;
  color: string;
}

interface WorkflowStepNode {
  id: string;
  levelLabel: string;
  title: string;
  shortSubtitle: string;
  role: string;
  icon: ReactNode;
  accent: 'brand' | 'info' | 'pass' | 'warn';
  systemStatus?: ChangeRequestStatus;
  customStatusLabel?: string;
  customStatusColor?: string;
  entryCondition: string;
  actions: readonly WorkflowActionChip[];
  businessNotes: readonly string[];
  hasBranchIndicators?: boolean;
}

const DIRECTOR_ROUTING_NOTE =
  'Phòng Đào tạo và Bảo đảm chất lượng cấu hình Cấp 2 theo khối kiến thức. Ngoại lệ của từng học phần được ưu tiên hơn mặc định của khối. Nếu chưa có cấu hình, học phần vẫn cần Giám đốc CTĐT duyệt.';

const COURSE_STEPS: readonly WorkflowStepNode[] = [
  {
    id: 'course-draft',
    levelLabel: 'Khởi tạo',
    title: 'Giảng viên (Soạn thảo)',
    shortSubtitle: 'Mở bản nháp trên học phần hoặc đề cương cần sửa',
    role: 'Giảng viên hoặc cán bộ có quyền đề xuất',
    icon: <EditOutlined />,
    accent: 'brand',
    systemStatus: 'DRAFT',
    entryCondition:
      'Học phần / Đề cương không có đề xuất khác đang mở song song; bản nháp được tạo từ dữ liệu mới nhất.',
    actions: [
      { label: 'Lưu nháp', color: 'default' },
      { label: 'Gửi duyệt', color: 'processing' },
      { label: 'Xóa nháp', color: 'error' },
    ],
    businessNotes: [
      'Hệ thống tự tính bảng đối chiếu thay đổi trực tiếp giữa bản nháp và bản đang ban hành.',
      'Có thể đính kèm tờ trình, biên bản họp nhóm chuyên môn trước khi gửi.',
      'Nếu dữ liệu gốc thay đổi khi đang soạn, hệ thống nhắc cập nhật bản nháp từ dữ liệu mới nhất.',
    ],
  },
  {
    id: 'course-l1',
    levelLabel: 'Cấp 1',
    title: 'Điều phối nhóm chuyên môn',
    shortSubtitle: 'Thẩm định học thuật cấp bộ môn / nhóm CM',
    role: 'Điều phối nhóm chuyên môn',
    icon: <TeamOutlined />,
    accent: 'info',
    systemStatus: 'PENDING_COORDINATOR',
    entryCondition:
      'Đề xuất được Giảng viên gửi từ trạng thái Nháp và học phần thuộc Khoa quản lý.',
    actions: [
      { label: 'Đồng ý', color: 'success' },
      { label: 'Trả lại', color: 'warning' },
      { label: 'Từ chối', color: 'error' },
      { label: 'PĐT & BĐCL duyệt thay', color: 'processing' },
    ],
    businessNotes: [
      'Kiểm tra nội dung chuyên môn, chuẩn đầu ra học phần (CLO), tài liệu học tập và công thức đánh giá.',
      'Nếu người đề xuất chính là Điều phối của nhóm đó, hệ thống tự động bỏ qua Cấp 1.',
      'Trả lại sẽ đưa đề xuất về Nháp kèm nhận xét; Từ chối sẽ đóng đề xuất vĩnh viễn.',
    ],
    hasBranchIndicators: true,
  },
  {
    id: 'course-l2',
    levelLabel: 'Cấp 2 · Song song',
    title: 'Giám đốc CTĐT (Song song)',
    shortSubtitle:
      'Khi học phần yêu cầu Cấp 2, mọi CTĐT đang dùng học phần cùng duyệt',
    role: 'Giám đốc Chương trình đào tạo',
    icon: <ApartmentOutlined />,
    accent: 'info',
    systemStatus: 'PENDING_DIRECTOR',
    entryCondition:
      'Sau Cấp 1, nếu quy định của học phần yêu cầu Cấp 2, hệ thống chuyển đề xuất đến các Giám đốc CTĐT liên quan. Nếu được miễn, đề xuất chuyển thẳng đến Cấp 3.',
    actions: [
      { label: 'Đồng ý', color: 'success' },
      { label: 'Trả lại', color: 'warning' },
      { label: 'Từ chối', color: 'error' },
      { label: 'PĐT & BĐCL duyệt thay', color: 'processing' },
    ],
    businessNotes: [
      DIRECTOR_ROUTING_NOTE,
      'Cơ chế duyệt song song: nếu học phần dùng chung ở 3 CTĐT, cả 3 Giám đốc CTĐT đều nhận tác vụ độc lập.',
      'Chỉ cần 1 Giám đốc CTĐT Trả lại hoặc Từ chối, toàn bộ bước song song dừng ngay để tránh xung đột.',
      'Tất cả Giám đốc CTĐT đều Đồng ý mới mở khóa sang Cấp 3.',
    ],
    hasBranchIndicators: true,
  },
  {
    id: 'course-l3',
    levelLabel: 'Cấp 3 · Cấp Khoa',
    title: 'Ban lãnh đạo khoa',
    shortSubtitle: 'Đại diện lãnh đạo khoa quản lý học phần phê duyệt',
    role: 'Ban lãnh đạo khoa (bất kỳ lãnh đạo khoa nào duyệt)',
    icon: <AuditOutlined />,
    accent: 'brand',
    systemStatus: 'PENDING_FACULTY_LEADERSHIP',
    entryCondition:
      'Đề xuất vào hàng chờ chung của Khoa khi tất cả Giám đốc CTĐT đã đồng ý hoặc học phần được miễn Cấp 2.',
    actions: [
      { label: 'Đồng ý', color: 'success' },
      { label: 'Trả lại', color: 'warning' },
      { label: 'Từ chối', color: 'error' },
      { label: 'PĐT & BĐCL duyệt thay', color: 'processing' },
    ],
    businessNotes: [
      'Bất kỳ lãnh đạo khoa nào (Trưởng khoa / Phó Trưởng khoa) xử lý là hoàn tất Cấp 3.',
      'Đảm bảo thẩm quyền quản lý cấp Khoa trước khi trình lên cấp Trường.',
    ],
    hasBranchIndicators: true,
  },
  {
    id: 'course-l4',
    levelLabel: 'Cấp 4 · Ban hành',
    title: 'Phòng Đào tạo và Bảo đảm chất lượng (Ban hành)',
    shortSubtitle: 'Phê duyệt cuối và chọn học kỳ hiệu lực',
    role: 'Phòng Đào tạo và Bảo đảm chất lượng',
    icon: <BankOutlined />,
    accent: 'brand',
    systemStatus: 'PENDING_ACADEMIC_OFFICE',
    entryCondition:
      'Đã hoàn tất Cấp 3 (hoặc chuyển thẳng đối với học phần Khoa ngoài).',
    actions: [
      { label: 'Phê duyệt cuối & Ban hành', color: 'success' },
      { label: 'Trả lại', color: 'warning' },
      { label: 'Từ chối', color: 'error' },
    ],
    businessNotes: [
      'Chọn ngày phê duyệt và học kỳ hiệu lực. Nhập văn bản phê duyệt nếu có.',
      'Với đề cương môn dùng chung, hệ thống cập nhật đồng bộ cho mọi CTĐT bị ảnh hưởng (thành công tất cả hoặc giữ nguyên).',
      'Không thể hoàn tác sau khi ban hành; sai sót sau ban hành được xử lý bằng Đính chính.',
    ],
    hasBranchIndicators: true,
  },
  {
    id: 'course-effective',
    levelLabel: 'Hoàn tất',
    title: 'Hiệu lực / Chờ học kỳ',
    shortSubtitle: 'Bản mới có hiệu lực ngay hoặc tự kích hoạt khi tới kỳ',
    role: 'Hệ thống tự kích hoạt',
    icon: <CheckCircleOutlined />,
    accent: 'pass',
    systemStatus: 'EFFECTIVE',
    entryCondition:
      'Phòng Đào tạo và Bảo đảm chất lượng đã hoàn tất phê duyệt cuối.',
    actions: [
      { label: 'Tự kích hoạt theo ngày bắt đầu học kỳ', color: 'success' },
    ],
    businessNotes: [
      'Nếu học kỳ hiệu lực đã bắt đầu: đề xuất chuyển ngay sang Đã có hiệu lực và phiên bản trở thành Mới nhất.',
      'Nếu học kỳ hiệu lực ở tương lai: phiên bản ở trạng thái Chờ hiệu lực và tự động kích hoạt đúng ngày bắt đầu học kỳ.',
    ],
  },
];

const PROGRAM_STEPS: readonly WorkflowStepNode[] = [
  {
    id: 'prog-draft',
    levelLabel: 'Khởi tạo',
    title: 'Giám đốc CTĐT (Khởi tạo)',
    shortSubtitle: 'Soạn thay đổi khung CTĐT, nhóm tự chọn, PLO/Ma trận',
    role: 'Giám đốc CTĐT hoặc Phòng Đào tạo và Bảo đảm chất lượng',
    icon: <EditOutlined />,
    accent: 'brand',
    systemStatus: 'DRAFT',
    entryCondition:
      'Chương trình đào tạo đang có phiên bản ban hành ổn định và không có đề xuất cấp CTĐT khác đang mở.',
    actions: [
      { label: 'Lưu nháp', color: 'default' },
      { label: 'Kiểm tra nhất quán', color: 'processing' },
      { label: 'Gửi duyệt', color: 'processing' },
    ],
    businessNotes: [
      'Áp dụng cho thay đổi Khung chương trình, Chuẩn đầu ra (PLO), Thông tin CTĐT.',
      'Bỏ qua Cấp 1 và Cấp 2 vì Giám đốc CTĐT chính là người chủ trì đề xuất.',
      'Phải vượt qua kiểm tra nhất quán (tổng tín chỉ, điều kiện tiên quyết, ma trận PLO) trước khi gửi.',
    ],
  },
  {
    id: 'prog-l3',
    levelLabel: 'Cấp 3 · Cấp Khoa',
    title: 'Ban lãnh đạo khoa',
    shortSubtitle: 'Hội đồng / Lãnh đạo khoa thẩm định khung CTĐT mới',
    role: 'Ban lãnh đạo khoa (bất kỳ lãnh đạo khoa nào duyệt)',
    icon: <AuditOutlined />,
    accent: 'brand',
    systemStatus: 'PENDING_FACULTY_LEADERSHIP',
    entryCondition:
      'Giám đốc CTĐT gửi đề xuất kèm biên bản họp hội đồng khoa / tờ trình.',
    actions: [
      { label: 'Đồng ý', color: 'success' },
      { label: 'Trả lại', color: 'warning' },
      { label: 'Từ chối', color: 'error' },
      { label: 'PĐT & BĐCL duyệt thay', color: 'processing' },
    ],
    businessNotes: [
      'Bất kỳ lãnh đạo nào của Khoa chủ quản đều có thể xem bảng đối chiếu thay đổi và phê duyệt.',
      'Kiểm tra sự phù hợp với chuẩn đầu ra ngành và quy chế đào tạo của Trường.',
    ],
    hasBranchIndicators: true,
  },
  {
    id: 'prog-l4',
    levelLabel: 'Cấp 4 · Ban hành',
    title: 'Phòng Đào tạo và Bảo đảm chất lượng (Ban hành)',
    shortSubtitle: 'Thẩm định quy chế, cấp số QĐ & ban hành phiên bản CTĐT',
    role: 'Phòng Đào tạo và Bảo đảm chất lượng',
    icon: <BankOutlined />,
    accent: 'brand',
    systemStatus: 'PENDING_ACADEMIC_OFFICE',
    entryCondition: 'Ban lãnh đạo khoa đã phê duyệt ở Cấp 3.',
    actions: [
      { label: 'Phê duyệt cuối & Ban hành', color: 'success' },
      { label: 'Trả lại', color: 'warning' },
      { label: 'Từ chối', color: 'error' },
    ],
    businessNotes: [
      'Đóng băng toàn bộ khung chương trình, chuẩn đầu ra (PLO) và danh sách đề cương đi kèm thành phiên bản mới.',
      'Phiên bản mới không tự ghi đè các khóa cũ; Phòng Đào tạo và Bảo đảm chất lượng chủ động gán cho các khóa tuyển sinh phù hợp.',
    ],
    hasBranchIndicators: true,
  },
  {
    id: 'prog-effective',
    levelLabel: 'Hoàn tất',
    title: 'Phiên bản Mới nhất / Chờ học kỳ',
    shortSubtitle: 'Ghi nhận lịch sử phiên bản & sẵn sàng gán cho khóa',
    role: 'Hệ thống tự kích hoạt',
    icon: <CheckCircleOutlined />,
    accent: 'pass',
    systemStatus: 'EFFECTIVE',
    entryCondition: 'Hoàn tất ban hành tại Cấp 4.',
    actions: [
      { label: 'Kích hoạt phiên bản', color: 'success' },
      { label: 'Gán cho Khóa tuyển sinh', color: 'processing' },
    ],
    businessNotes: [
      'Khi phiên bản mới có hiệu lực, phiên bản trước được lưu trong lịch sử để tra cứu.',
      'Các khóa cũ giữ nguyên phiên bản đã gán cho đến khi có lịch áp dụng mới.',
    ],
  },
];

const SPECIAL_STEPS: readonly WorkflowStepNode[] = [
  {
    id: 'special-director-exempt',
    levelLabel: 'Miễn Cấp 2',
    title: 'Bỏ qua Giám đốc CTĐT',
    shortSubtitle: 'Theo khối kiến thức hoặc ngoại lệ của học phần',
    role: 'Phòng Đào tạo và Bảo đảm chất lượng',
    icon: <ApartmentOutlined />,
    accent: 'info',
    customStatusLabel: 'Bỏ qua Cấp 2',
    entryCondition: 'Quy định có hiệu lực của học phần cho phép bỏ qua Cấp 2.',
    actions: [{ label: 'Chuyển từ Cấp 1 đến Cấp 3', color: 'processing' }],
    businessNotes: [DIRECTOR_ROUTING_NOTE],
  },
  {
    id: 'special-external',
    levelLabel: 'Tuyến rút gọn',
    title: 'Học phần Khoa ngoài',
    shortSubtitle:
      'Triết học, Giải tích, Tiếng Anh… chuyển thẳng Phòng Đào tạo và Bảo đảm chất lượng',
    role: 'Phòng Đào tạo và Bảo đảm chất lượng xử lý trực tiếp',
    icon: <ThunderboltOutlined />,
    accent: 'info',
    systemStatus: 'PENDING_ACADEMIC_OFFICE',
    entryCondition:
      'Học phần thuộc đơn vị ngoài Khoa CNTT (không có Điều phối / Lãnh đạo khoa quản lý trực tiếp trong phạm vi hệ thống).',
    actions: [
      { label: 'Bỏ qua Cấp 1–3', color: 'blue' },
      { label: 'Phê duyệt cuối', color: 'success' },
      { label: 'Trả lại / Từ chối', color: 'warning' },
    ],
    businessNotes: [
      'Hệ thống tự động đánh dấu Cấp 1, Cấp 2, Cấp 3 là Bỏ qua và chuyển thẳng tới Phòng Đào tạo và Bảo đảm chất lượng.',
      'Tránh tình trạng đề xuất bị treo vì không tìm thấy người duyệt nội bộ ở đơn vị ngoài.',
    ],
  },
  {
    id: 'special-return-reject',
    levelLabel: 'Rẽ nhánh xử lý',
    title: 'Trả sửa / Từ chối',
    shortSubtitle: 'Quay về Nháp (giữ lịch sử) hoặc Đóng đề xuất vĩnh viễn',
    role: 'Bất kỳ cấp duyệt nào',
    icon: <RollbackOutlined />,
    accent: 'warn',
    systemStatus: 'REJECTED',
    customStatusLabel: 'Nháp (Trả sửa) / Bị từ chối',
    customStatusColor: 'warning',
    entryCondition:
      'Người duyệt phát hiện thiếu hồ sơ, sai công thức điểm hoặc đề xuất không phù hợp quy chế.',
    actions: [
      { label: 'Trả lại (bắt buộc lý do)', color: 'warning' },
      { label: 'Từ chối (đóng đề xuất)', color: 'error' },
      { label: 'Rút đề xuất (người tạo)', color: 'default' },
    ],
    businessNotes: [
      'Trả lại: Đề xuất quay về trạng thái Nháp để người đề xuất chỉnh sửa và gửi lại. Mọi lịch sử nhận xét vòng trước vẫn được giữ nguyên.',
      'Từ chối: Kết thúc vòng đời đề xuất ngay lập tức; giải phóng khóa để có thể tạo đề xuất mới khác.',
      'Cả hai thao tác đều bắt buộc nhập lý do rõ ràng và gửi thông báo ngay tới người đề xuất.',
    ],
  },
  {
    id: 'special-override',
    levelLabel: 'Cơ chế dự phòng',
    title: 'PĐT & BĐCL duyệt thay',
    shortSubtitle:
      'Phòng Đào tạo và Bảo đảm chất lượng xử lý khi cấp duyệt bị kẹt / vắng mặt đột xuất',
    role: 'Phòng Đào tạo và Bảo đảm chất lượng',
    icon: <SwapOutlined />,
    accent: 'brand',
    customStatusLabel: 'Phòng Đào tạo và Bảo đảm chất lượng duyệt thay',
    customStatusColor: 'processing',
    entryCondition:
      'Đề xuất đang chờ ở Cấp 1, Cấp 2 hoặc Cấp 3 nhưng người duyệt vắng mặt dài ngày và không có ủy quyền.',
    actions: [
      { label: 'Đồng ý thay', color: 'success' },
      { label: 'Trả lại thay', color: 'warning' },
      { label: 'Từ chối thay', color: 'error' },
    ],
    businessNotes: [
      'Bắt buộc ghi rõ lý do duyệt thay; hệ thống lưu vết nhật ký đầy đủ (ai duyệt thay, thay cho ai, vào lúc nào).',
      'Ngoài duyệt thay, người duyệt cũng có thể chủ động thiết lập Ủy quyền duyệt có thời hạn trước khi đi công tác.',
    ],
  },
  {
    id: 'special-atomic',
    levelLabel: 'Toàn vẹn dữ liệu',
    title: 'Cập nhật đồng bộ',
    shortSubtitle:
      'Đề cương môn dùng chung nhiều CTĐT — thành công tất cả hoặc giữ nguyên',
    role: 'Hệ thống kiểm tra và cập nhật đồng bộ',
    icon: <SafetyCertificateOutlined />,
    accent: 'pass',
    customStatusLabel: 'Bảo vệ đồng bộ',
    customStatusColor: 'green',
    entryCondition:
      'Phòng Đào tạo và Bảo đảm chất lượng bấm Phê duyệt cuối cho một đề xuất sửa đề cương học phần đang dùng chung ở nhiều CTĐT.',
    actions: [
      { label: 'Kiểm tra đồng thời mọi CTĐT', color: 'processing' },
      { label: 'Hủy toàn bộ nếu 1 CTĐT lỗi', color: 'error' },
    ],
    businessNotes: [
      'Khi Phòng Đào tạo duyệt đề cương môn dùng chung, hệ thống tạo phiên bản mới đồng loạt cho mọi CTĐT liên quan trong cùng một lần xử lý.',
      'Nếu bất kỳ CTĐT nào phát sinh lỗi (ví dụ: dữ liệu gốc vừa bị thay đổi hoặc thiếu điều kiện ban hành), toàn bộ thao tác được hủy để giữ nguyên trạng thái ban đầu.',
      'Đề xuất giữ nguyên ở trạng thái "Chờ Phòng Đào tạo và Bảo đảm chất lượng duyệt", tuyệt đối không cập nhật nửa vời.',
    ],
  },
];

const WORKFLOW_TABS: readonly {
  value: WorkflowMode;
  label: string;
  description: string;
  steps: readonly WorkflowStepNode[];
}[] = [
  {
    value: 'COURSE_4_LEVEL',
    label: 'Học phần & Đề cương (4 cấp)',
    description:
      'Quy trình chuẩn khi Giảng viên đề xuất chỉnh sửa học phần, đề cương chi tiết, CLO hoặc công thức điểm.',
    steps: COURSE_STEPS,
  },
  {
    value: 'PROGRAM_2_LEVEL',
    label: 'CTĐT & Khung chương trình (2 cấp)',
    description:
      'Quy trình dành cho Giám đốc CTĐT khi đề xuất thay đổi khung chương trình, nhóm tự chọn hoặc chuẩn đầu ra PLO.',
    steps: PROGRAM_STEPS,
  },
  {
    value: 'SPECIAL_CASES',
    label: 'Trường hợp đặc biệt & Cơ chế bảo vệ',
    description:
      'Các tuyến rút gọn, rẽ nhánh trả sửa/từ chối, quyền duyệt thay của Phòng Đào tạo và Bảo đảm chất lượng và bảo vệ toàn vẹn dữ liệu.',
    steps: SPECIAL_STEPS,
  },
];

const ACCENT_VARS = {
  '--wf-brand': palette.brand,
  '--wf-brand-strong': palette.brandStrong,
  '--wf-brand-soft': palette.brandSoft,
  '--wf-info': palette.info,
  '--wf-info-soft': palette.infoSoft,
  '--wf-pass': palette.pass,
  '--wf-pass-soft': palette.passSoft,
  '--wf-warn': palette.warn,
  '--wf-warn-soft': palette.warnSoft,
  '--wf-ink': palette.slate800,
  '--wf-muted': palette.slate500,
  '--wf-border': palette.slate200,
  '--wf-canvas': palette.slate50,
  '--wf-surface': palette.white,
} as CSSProperties;

export function ApprovalWorkflowPage() {
  const canCreate = useCan(PERMISSIONS.changeRequestCreate);
  const canManageOrgUnits = useCan(PERMISSIONS.orgUnitManage);
  const [mode, setMode] = useState<WorkflowMode>('COURSE_4_LEVEL');
  const [selectedId, setSelectedId] = useState<string>(COURSE_STEPS[0].id);

  const activeTab =
    WORKFLOW_TABS.find((tab) => tab.value === mode) ?? WORKFLOW_TABS[0];
  const selectedStep =
    activeTab.steps.find((step) => step.id === selectedId) ??
    activeTab.steps[0];

  const handleModeChange = (nextMode: WorkflowMode) => {
    setMode(nextMode);
    const nextTab = WORKFLOW_TABS.find((tab) => tab.value === nextMode);
    if (nextTab?.steps[0]) {
      setSelectedId(nextTab.steps[0].id);
    }
  };

  return (
    <Flex vertical gap="large" style={ACCENT_VARS}>
      <PageHeader
        title="Quy trình đề xuất và phê duyệt"
        subtitle="Sơ đồ tương tác giải thích từng cấp thẩm định, điều kiện chuyển bước và cơ chế bảo vệ toàn vẹn dữ liệu."
        actions={
          <>
            <Link to={ROUTES.changeRequests}>
              <Button icon={<UnorderedListOutlined />}>
                Xem danh sách đề xuất
              </Button>
            </Link>
            {canCreate && (
              <Link to={ROUTES.changeRequestNew}>
                <Button type="primary" icon={<PlusOutlined />}>
                  Tạo đề xuất mới
                </Button>
              </Link>
            )}
          </>
        }
      />

      <Flex vertical gap={8}>
        <Segmented<WorkflowMode>
          value={mode}
          onChange={handleModeChange}
          options={WORKFLOW_TABS.map((tab) => ({
            value: tab.value,
            label: tab.label,
          }))}
          size="large"
        />
        <Typography.Text type="secondary">
          {activeTab.description} Chọn vào từng bước trên sơ đồ để xem chi tiết
          quyền thao tác và quy tắc nghiệp vụ.
        </Typography.Text>
      </Flex>

      <div className={styles.workspace}>
        <Card
          className={styles.diagramCard}
          title={
            <Flex align="center" gap={8}>
              <FileProtectOutlined style={{ color: palette.brand }} />
              <span>{activeTab.label}</span>
            </Flex>
          }
          extra={
            <Typography.Text type="secondary" style={{ fontSize: 13.5 }}>
              Nhấn vào từng bước để xem chi tiết
            </Typography.Text>
          }
        >
          {mode === 'SPECIAL_CASES' ? (
            <div
              className={styles.specialGrid}
              role="list"
              aria-label="Các trường hợp đặc biệt và cơ chế bảo vệ"
            >
              {activeTab.steps.map((step) => {
                const isSelected = step.id === selectedStep.id;
                return (
                  <div key={step.id} role="listitem">
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedId(step.id)}
                      className={`${styles.nodeButton} ${styles.specialNode} ${styles[`accent_${step.accent}`]} ${isSelected ? styles.nodeSelected : ''}`}
                    >
                      <div className={styles.nodeHeader}>
                        <span className={styles.nodeIcon}>{step.icon}</span>
                        <span className={styles.levelBadge}>
                          {step.levelLabel}
                        </span>
                      </div>
                      <div className={styles.nodeTitle}>{step.title}</div>
                      <div className={styles.nodeSubtitle}>
                        {step.shortSubtitle}
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              className={styles.flowColumn}
              role="list"
              aria-label={`Sơ đồ ${activeTab.label}`}
            >
              {activeTab.steps.map((step, index) => {
                const isSelected = step.id === selectedStep.id;
                const isLast = index === activeTab.steps.length - 1;
                return (
                  <div
                    key={step.id}
                    className={styles.flowStepWrapper}
                    role="listitem"
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedId(step.id)}
                      className={`${styles.nodeButton} ${styles[`accent_${step.accent}`]} ${isSelected ? styles.nodeSelected : ''}`}
                    >
                      <div className={styles.nodeMainRow}>
                        <span className={styles.nodeIcon}>{step.icon}</span>
                        <div className={styles.nodeContent}>
                          <div className={styles.nodeMetaRow}>
                            <span className={styles.levelBadge}>
                              {step.levelLabel}
                            </span>
                            {step.systemStatus && (
                              <Tag
                                color={REQUEST_STATUS_COLORS[step.systemStatus]}
                                style={{ marginInlineEnd: 0 }}
                              >
                                {REQUEST_STATUS_LABELS[step.systemStatus]}
                              </Tag>
                            )}
                          </div>
                          <div className={styles.nodeTitle}>{step.title}</div>
                          <div className={styles.nodeSubtitle}>
                            {step.shortSubtitle}
                          </div>
                        </div>
                      </div>

                      {step.hasBranchIndicators && (
                        <div className={styles.branchRow}>
                          <span className={styles.branchChipReturn}>
                            ↩ Trả lại → Nháp
                          </span>
                          <span className={styles.branchChipReject}>
                            ✕ Từ chối → Đóng
                          </span>
                          {step.id !== 'course-l4' && step.id !== 'prog-l4' && (
                            <span className={styles.branchChipOverride}>
                              ⇄ PĐT & BĐCL duyệt thay
                            </span>
                          )}
                        </div>
                      )}
                    </button>

                    {!isLast && (
                      <div className={styles.connector} aria-hidden="true">
                        <span className={styles.connectorLine} />
                        <span className={styles.connectorArrow}>
                          <ArrowDownOutlined />
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card
          className={styles.inspectorCard}
          title="Chi tiết bước duyệt"
          extra={
            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
              {selectedStep.levelLabel}
            </Tag>
          }
        >
          <Flex vertical gap={16}>
            <Flex align="center" gap={12}>
              <span
                className={`${styles.inspectorIcon} ${styles[`accent_${selectedStep.accent}`]}`}
              >
                {selectedStep.icon}
              </span>
              <div>
                <Typography.Title level={4} style={{ margin: 0, fontSize: 17 }}>
                  {selectedStep.title}
                </Typography.Title>
                <Typography.Text type="secondary" style={{ fontSize: 14 }}>
                  {selectedStep.shortSubtitle}
                </Typography.Text>
              </div>
            </Flex>

            <Divider style={{ margin: 0 }} />

            <div className={styles.inspectorSection}>
              <span className={styles.inspectorLabel}>Vai trò thực hiện</span>
              <Typography.Text strong>{selectedStep.role}</Typography.Text>
            </div>

            <div className={styles.inspectorSection}>
              <span className={styles.inspectorLabel}>
                Trạng thái hệ thống tương ứng
              </span>
              <div>
                {selectedStep.systemStatus ? (
                  <Tag color={REQUEST_STATUS_COLORS[selectedStep.systemStatus]}>
                    {REQUEST_STATUS_LABELS[selectedStep.systemStatus]}
                  </Tag>
                ) : (
                  <Tag color={selectedStep.customStatusColor ?? 'default'}>
                    {selectedStep.customStatusLabel}
                  </Tag>
                )}
              </div>
            </div>

            <div className={styles.inspectorSection}>
              <span className={styles.inspectorLabel}>Điều kiện đầu vào</span>
              <Typography.Paragraph style={{ margin: 0 }}>
                {selectedStep.entryCondition}
              </Typography.Paragraph>
            </div>

            <div className={styles.inspectorSection}>
              <span className={styles.inspectorLabel}>Quyền thao tác</span>
              <Flex wrap gap={6}>
                {selectedStep.actions.map((action) => (
                  <Tag
                    key={action.label}
                    color={action.color}
                    style={{ marginInlineEnd: 0 }}
                  >
                    {action.label}
                  </Tag>
                ))}
              </Flex>
            </div>

            <div className={styles.inspectorSection}>
              <span className={styles.inspectorLabel}>
                Ghi chú nghiệp vụ quan trọng
              </span>
              <ul className={styles.notesList}>
                {selectedStep.businessNotes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
              {canManageOrgUnits &&
                (selectedStep.id === 'course-l2' ||
                  selectedStep.id === 'special-director-exempt') && (
                  <Link to={ROUTES.knowledgeBlocks}>
                    Cấu hình Cấp 2 theo khối kiến thức
                  </Link>
                )}
            </div>

            <Divider style={{ margin: 0 }} />

            <Flex wrap gap={8}>
              <Link to={ROUTES.changeRequests}>
                <Button icon={<UnorderedListOutlined />}>
                  Xem danh sách đề xuất
                </Button>
              </Link>
              {canCreate && (
                <Link to={ROUTES.changeRequestNew}>
                  <Button type="primary" icon={<PlusOutlined />}>
                    Tạo đề xuất mới
                  </Button>
                </Link>
              )}
            </Flex>
          </Flex>
        </Card>
      </div>
    </Flex>
  );
}
