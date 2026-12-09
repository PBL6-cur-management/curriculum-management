import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  CompassOutlined,
  DeploymentUnitOutlined,
  InfoCircleOutlined,
  TagOutlined,
} from '@ant-design/icons';
import { Flex, Tag, Typography } from 'antd';
import type {
  ChangeRequestType,
  ChangeTargetType,
} from '../api/changeRequests';
import {
  REQUEST_TYPE_LABELS,
  TARGET_TYPE_LABELS,
} from '../constants/changeRequestLabels';
import { palette, radius } from '../../../shared/design-system/tokens';

interface RequestTypeScopeGuideProps {
  requestType?: ChangeRequestType;
  targetType?: ChangeTargetType;
}

interface ScopeGuideContent {
  summary: string;
  targetLabel: string;
  editableItems: readonly string[];
  excludedItems: readonly string[];
  approvalFlow: string;
  versionImpact: string;
}

function resolveGuide(
  requestType: ChangeRequestType,
  targetType?: ChangeTargetType,
): ScopeGuideContent {
  switch (requestType) {
    case 'CURRICULUM':
      return {
        summary:
          'Điều chỉnh cấu trúc học phần, chuyên ngành, nhóm tự chọn và các định mức tín chỉ / học kỳ của chương trình đào tạo.',
        targetLabel: TARGET_TYPE_LABELS.PROGRAM,
        editableItems: [
          'Thêm, xóa, sắp xếp học phần theo học kỳ và khối kiến thức',
          'Định mức Tổng số tín chỉ, Tín chỉ bắt buộc, Tín chỉ tự chọn và Số học kỳ',
          'Tạo/sửa chuyên ngành (định hướng) và gán học phần vào chuyên ngành',
          'Thiết lập nhóm học phần tự chọn (tín chỉ / số học phần tối thiểu)',
          'Điều kiện tiên quyết, học trước, song hành trong khung chương trình',
        ],
        excludedItems: [
          'Tên chương trình đào tạo, mã ngành và tên ngành → chọn loại “Thông tin chương trình”',
          'Chuẩn đầu ra PLO và ma trận ánh xạ → chọn loại “Chuẩn đầu ra (PLO/CLO)”',
        ],
        approvalFlow:
          '2 cấp: Ban lãnh đạo khoa → Phòng Đào tạo và Bảo đảm chất lượng',
        versionImpact: 'Ban hành phiên bản chính mới (ví dụ 1.0 → 2.0)',
      };
    case 'PROGRAM_INFO':
      return {
        summary:
          'Cập nhật thông tin định danh chung của chương trình đào tạo mà không thay đổi cấu trúc khung học phần.',
        targetLabel: TARGET_TYPE_LABELS.PROGRAM,
        editableItems: [
          'Tên chương trình đào tạo',
          'Ngành đào tạo (mã ngành và tên ngành)',
        ],
        excludedItems: [
          'Tổng số tín chỉ, tín chỉ bắt buộc/tự chọn và số học kỳ → chọn loại “Khung chương trình”',
          'Danh sách học phần, chuyên ngành, nhóm tự chọn → chọn loại “Khung chương trình”',
        ],
        approvalFlow:
          '2 cấp: Ban lãnh đạo khoa → Phòng Đào tạo và Bảo đảm chất lượng',
        versionImpact: 'Ban hành phiên bản phụ mới (ví dụ 1.0 → 1.1)',
      };
    case 'OUTCOME':
      if (targetType === 'PROGRAM') {
        return {
          summary:
            'Cập nhật hệ thống chuẩn đầu ra chương trình đào tạo (PLO) và các ma trận ánh xạ liên quan.',
          targetLabel: TARGET_TYPE_LABELS.PROGRAM,
          editableItems: [
            'Thêm, sửa, xóa chuẩn đầu ra chương trình (PLO) và nhóm năng lực',
            'Ma trận ánh xạ Học phần – PLO (trọng số đóng góp)',
            'Ma trận ánh xạ CLO – PLO giữa đề cương học phần và chương trình',
          ],
          excludedItems: [
            'Thêm/xóa học phần hoặc sửa tín chỉ, số học kỳ → chọn loại “Khung chương trình”',
            'Sửa chuẩn đầu ra học phần (CLO) → chuyển đối tượng sang “Học phần”',
          ],
          approvalFlow:
            '2 cấp: Ban lãnh đạo khoa → Phòng Đào tạo và Bảo đảm chất lượng',
          versionImpact: 'Ban hành phiên bản chính mới (ví dụ 1.0 → 2.0)',
        };
      }
      if (targetType === 'COURSE') {
        return {
          summary:
            'Cập nhật chuẩn đầu ra học phần (CLO) trên bản nháp đề cương chi tiết.',
          targetLabel: TARGET_TYPE_LABELS.COURSE,
          editableItems: [
            'Thêm, sửa, xóa chuẩn đầu ra học phần (CLO)',
            'Cập nhật mô tả, mức độ nhận thức và thứ tự CLO của học phần',
          ],
          excludedItems: [
            'Mô tả học phần, nội dung chương/buổi, tài liệu → chọn loại “Nội dung đề cương”',
            'Trọng số điểm và công thức đánh giá → chọn loại “Công thức tính điểm”',
            'Chuẩn đầu ra chương trình (PLO) → chuyển đối tượng sang “Chương trình đào tạo”',
          ],
          approvalFlow:
            '4 cấp: Điều phối nhóm → Giám đốc CTĐT → BLD Khoa → Phòng Đào tạo và Bảo đảm chất lượng',
          versionImpact:
            'Ban hành bản đề cương mới & tăng phiên bản phụ của các CTĐT có học phần',
        };
      }
      return {
        summary:
          'Cập nhật chuẩn đầu ra chương trình (PLO) hoặc chuẩn đầu ra học phần (CLO) tùy theo đối tượng đã chọn.',
        targetLabel: 'Học phần / Chương trình đào tạo',
        editableItems: [
          'Đối tượng Học phần: thêm, sửa, xóa CLO của đề cương học phần',
          'Đối tượng CTĐT: thêm, sửa, xóa PLO, ma trận Học phần–PLO và CLO–PLO',
        ],
        excludedItems: [
          'Nội dung bài giảng hoặc công thức tính điểm → chọn đúng loại đề xuất tương ứng',
        ],
        approvalFlow: '4 cấp (Học phần) hoặc 2 cấp (Chương trình đào tạo)',
        versionImpact: 'Phiên bản chính (PLO) hoặc phiên bản phụ (CLO)',
      };
    case 'SYLLABUS_CONTENT':
      return {
        summary:
          'Chỉnh sửa nội dung giảng dạy, mục tiêu, phân bố giờ học và tài liệu của đề cương chi tiết học phần.',
        targetLabel: TARGET_TYPE_LABELS.COURSE,
        editableItems: [
          'Thông tin chung, mô tả học phần và mục tiêu học phần',
          'Phân bố số tiết (lý thuyết, thực hành, thí nghiệm, tự học)',
          'Nội dung chi tiết từng chương/buổi học và phương pháp giảng dạy',
          'Giáo trình, tài liệu tham khảo và quy định học phần',
        ],
        excludedItems: [
          'Công thức đánh giá, trọng số điểm và điểm điều kiện → chọn loại “Công thức tính điểm”',
          'Chuẩn đầu ra học phần (CLO) → chọn loại “Chuẩn đầu ra (PLO/CLO)”',
        ],
        approvalFlow:
          '4 cấp: Điều phối nhóm → Giám đốc CTĐT → BLD Khoa → Phòng Đào tạo và Bảo đảm chất lượng',
        versionImpact:
          'Ban hành bản đề cương mới & cập nhật phiên bản phụ của các CTĐT liên quan',
      };
    case 'GRADING_FORMULA':
      return {
        summary:
          'Thay đổi cơ cấu đánh giá, trọng số điểm thành phần và ánh xạ đánh giá với chuẩn đầu ra học phần.',
        targetLabel: TARGET_TYPE_LABELS.COURSE,
        editableItems: [
          'Thêm, sửa, xóa thành phần đánh giá (chuyên cần, bài tập, giữa kỳ, cuối kỳ...)',
          'Điều chỉnh trọng số từng thành phần (tổng 100%) và hình thức đánh giá',
          'Thiết lập điểm điều kiện / điểm liệt cho thành phần bắt buộc',
          'Ánh xạ thành phần đánh giá với các CLO tương ứng',
        ],
        excludedItems: [
          'Nội dung giảng dạy, tài liệu tham khảo → chọn loại “Nội dung đề cương”',
          'Danh sách CLO của học phần → chọn loại “Chuẩn đầu ra (PLO/CLO)”',
        ],
        approvalFlow:
          '4 cấp: Điều phối nhóm → Giám đốc CTĐT → BLD Khoa → Phòng Đào tạo và Bảo đảm chất lượng',
        versionImpact:
          'Ban hành bản đề cương mới & cập nhật phiên bản phụ của các CTĐT liên quan',
      };
    case 'COURSE_RELATION':
      return {
        summary:
          'Điều chỉnh thuộc tính danh mục học phần và mối quan hệ học thuật với các học phần khác trong toàn trường.',
        targetLabel: TARGET_TYPE_LABELS.COURSE,
        editableItems: [
          'Tên học phần, số tín chỉ và loại học phần',
          'Nhóm chuyên môn phụ trách học phần',
          'Thêm, sửa, xóa quan hệ tiên quyết, học trước, song hành',
          'Thiết lập nhóm học phần tương đương / thay thế',
        ],
        excludedItems: [
          'Nội dung đề cương chi tiết, CLO, công thức điểm → chọn loại đề xuất đề cương tương ứng',
        ],
        approvalFlow:
          '4 cấp: Điều phối nhóm → Giám đốc CTĐT → BLD Khoa → Phòng Đào tạo và Bảo đảm chất lượng',
        versionImpact: 'Áp dụng trực tiếp lên danh mục học phần khi phê duyệt',
      };
    case 'ORGANIZATION':
      return {
        summary:
          'Đề xuất điều chỉnh nhân sự phụ trách nhóm chuyên môn hoặc chương trình đào tạo.',
        targetLabel: 'Nhóm chuyên môn / Chương trình đào tạo',
        editableItems: [
          'Bổ sung hoặc kết thúc phân công thành viên / điều phối viên nhóm chuyên môn',
          'Bổ nhiệm hoặc kết thúc phân công Giám đốc chương trình đào tạo',
        ],
        excludedItems: [
          'Thay đổi học phần, đề cương hoặc khung CTĐT → dùng đề xuất dữ liệu đào tạo',
        ],
        approvalFlow: '1 cấp: Phòng Đào tạo và Bảo đảm chất lượng',
        versionImpact: 'Cập nhật phân công hiệu lực ngay khi phê duyệt',
      };
  }
}

export function RequestTypeScopeGuide({
  requestType,
  targetType,
}: RequestTypeScopeGuideProps) {
  if (!requestType) {
    return (
      <aside
        aria-label="Hướng dẫn phạm vi loại đề xuất"
        style={{
          background: palette.slate50,
          border: `1px dashed ${palette.slate300}`,
          borderRadius: radius.lg,
          padding: '18px 20px',
        }}
      >
        <Flex vertical gap={12}>
          <Flex align="center" gap={8}>
            <CompassOutlined style={{ color: palette.brand, fontSize: 16 }} />
            <Typography.Text
              strong
              style={{ fontSize: 14, color: palette.slate800 }}
            >
              Phạm vi thay đổi theo loại đề xuất
            </Typography.Text>
          </Flex>
          <Typography.Text
            type="secondary"
            style={{ fontSize: 13, lineHeight: 1.55 }}
          >
            Chọn một <strong>Loại đề xuất</strong> ở cột bên trái để xem chi
            tiết các nội dung được phép chỉnh sửa, phạm vi loại trừ và quy trình
            phê duyệt tương ứng.
          </Typography.Text>
          <Flex
            vertical
            gap={8}
            style={{
              borderTop: `1px solid ${palette.slate200}`,
              paddingTop: 12,
            }}
          >
            <Typography.Text
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: palette.slate600,
                textTransform: 'uppercase',
                letterSpacing: '0.03em',
              }}
            >
              Gợi ý chọn nhanh
            </Typography.Text>
            <Typography.Text
              style={{ fontSize: 12.5, color: palette.slate700 }}
            >
              <strong>Cấp Chương trình:</strong> Đổi khung môn học, chuyên
              ngành, định mức tín chỉ hoặc số học kỳ (loại Khung CTĐT); đổi tên
              CTĐT hoặc ngành (loại Thông tin CTĐT); đổi PLO & ma trận (loại
              Chuẩn đầu ra).
            </Typography.Text>
            <Typography.Text
              style={{ fontSize: 12.5, color: palette.slate700 }}
            >
              <strong>Cấp Học phần:</strong> Đổi nội dung đề cương, trọng số
              điểm, CLO hoặc quan hệ tiên quyết chọn đúng loại tương ứng.
            </Typography.Text>
          </Flex>
        </Flex>
      </aside>
    );
  }

  const guide = resolveGuide(requestType, targetType);

  return (
    <aside
      aria-label="Hướng dẫn phạm vi loại đề xuất"
      style={{
        background: palette.white,
        border: `1px solid ${palette.slate200}`,
        borderTop: `3px solid ${palette.brand}`,
        borderRadius: radius.lg,
        padding: '18px 20px',
      }}
    >
      <Flex vertical gap={14}>
        <Flex vertical gap={6}>
          <Flex align="center" justify="space-between" wrap gap={8}>
            <Typography.Text
              style={{
                fontSize: 11.5,
                fontWeight: 600,
                color: palette.brandStrong,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              Phạm vi chỉnh sửa
            </Typography.Text>
            <Tag color="blue" style={{ marginInlineEnd: 0, fontSize: 12 }}>
              {guide.targetLabel}
            </Tag>
          </Flex>
          <Typography.Title
            level={5}
            style={{ margin: 0, color: palette.slate900, lineHeight: 1.35 }}
          >
            Nội dung thay đổi — {REQUEST_TYPE_LABELS[requestType]}
          </Typography.Title>
          <Typography.Text
            type="secondary"
            style={{ fontSize: 13, lineHeight: 1.55 }}
          >
            {guide.summary}
          </Typography.Text>
        </Flex>

        <Flex
          vertical
          gap={8}
          style={{
            background: palette.passSoft,
            border: `1px solid ${palette.slate200}`,
            borderRadius: radius.md,
            padding: '12px 14px',
          }}
        >
          <Typography.Text
            strong
            style={{ fontSize: 12.5, color: palette.passStrong }}
          >
            Có thể chỉnh sửa trong loại đề xuất này
          </Typography.Text>
          <Flex vertical gap={6}>
            {guide.editableItems.map((item) => (
              <Flex key={item} align="flex-start" gap={8}>
                <CheckCircleOutlined
                  style={{
                    color: palette.pass,
                    fontSize: 13.5,
                    marginTop: 3,
                    flexShrink: 0,
                  }}
                />
                <Typography.Text
                  style={{
                    fontSize: 13,
                    color: palette.slate800,
                    lineHeight: 1.45,
                  }}
                >
                  {item}
                </Typography.Text>
              </Flex>
            ))}
          </Flex>
        </Flex>

        {guide.excludedItems.length > 0 && (
          <Flex vertical gap={6}>
            <Typography.Text
              strong
              style={{ fontSize: 12.5, color: palette.slate600 }}
            >
              Không thuộc phạm vi loại này
            </Typography.Text>
            {guide.excludedItems.map((item) => (
              <Flex key={item} align="flex-start" gap={8}>
                <CloseCircleOutlined
                  style={{
                    color: palette.slate400,
                    fontSize: 13,
                    marginTop: 3,
                    flexShrink: 0,
                  }}
                />
                <Typography.Text
                  type="secondary"
                  style={{ fontSize: 12.5, lineHeight: 1.45 }}
                >
                  {item}
                </Typography.Text>
              </Flex>
            ))}
          </Flex>
        )}

        <Flex
          vertical
          gap={6}
          style={{
            borderTop: `1px solid ${palette.slate200}`,
            paddingTop: 12,
          }}
        >
          <Flex align="flex-start" gap={8}>
            <DeploymentUnitOutlined
              style={{
                color: palette.brand,
                fontSize: 13.5,
                marginTop: 3,
                flexShrink: 0,
              }}
            />
            <Typography.Text
              style={{ fontSize: 12.5, color: palette.slate700 }}
            >
              <strong>Luồng duyệt:</strong> {guide.approvalFlow}
            </Typography.Text>
          </Flex>
          <Flex align="flex-start" gap={8}>
            <TagOutlined
              style={{
                color: palette.brand,
                fontSize: 13.5,
                marginTop: 3,
                flexShrink: 0,
              }}
            />
            <Typography.Text
              style={{ fontSize: 12.5, color: palette.slate700 }}
            >
              <strong>Hiệu lực sau duyệt:</strong> {guide.versionImpact}
            </Typography.Text>
          </Flex>
          <Flex align="flex-start" gap={8}>
            <InfoCircleOutlined
              style={{
                color: palette.slate400,
                fontSize: 13,
                marginTop: 3,
                flexShrink: 0,
              }}
            />
            <Typography.Text
              type="secondary"
              style={{ fontSize: 12, lineHeight: 1.45 }}
            >
              Sau khi tạo nháp, hệ thống sẽ tạo bản sao riêng để soạn nội dung
              và tự động đối chiếu khác biệt trước khi gửi duyệt.
            </Typography.Text>
          </Flex>
        </Flex>
      </Flex>
    </aside>
  );
}
