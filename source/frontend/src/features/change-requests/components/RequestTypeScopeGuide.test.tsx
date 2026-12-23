import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RequestTypeScopeGuide } from './RequestTypeScopeGuide';

describe('RequestTypeScopeGuide', () => {
  it.each([
    'SYLLABUS_CONTENT',
    'GRADING_FORMULA',
    'COURSE_RELATION',
    'OUTCOME',
  ] as const)('explains conditional director routing for %s', (requestType) => {
    render(
      <RequestTypeScopeGuide requestType={requestType} targetType="COURSE" />,
    );
    expect(screen.getByText(/bỏ qua Cấp 2/)).toHaveTextContent(
      'Cấu hình riêng của học phần được ưu tiên',
    );
  });

  it('describes course fields without bilingual names', () => {
    render(
      <RequestTypeScopeGuide
        requestType="COURSE_RELATION"
        targetType="COURSE"
      />,
    );
    expect(
      screen.getByText('Tên học phần, số tín chỉ và loại học phần'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/tiếng Anh/)).not.toBeInTheDocument();
  });

  it('shows quick-pick guidance before a request type is chosen', () => {
    render(<RequestTypeScopeGuide />);
    expect(
      screen.getByText('Phạm vi thay đổi theo loại đề xuất'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Gợi ý chọn nhanh/)).toBeInTheDocument();
  });

  it('lists credits and semesterCount under CURRICULUM and excludes them under PROGRAM_INFO', () => {
    const { rerender } = render(
      <RequestTypeScopeGuide requestType="CURRICULUM" targetType="PROGRAM" />,
    );
    expect(
      screen.getByText('Nội dung thay đổi — Khung chương trình'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Định mức Tổng số tín chỉ, Tín chỉ bắt buộc/),
    ).toBeInTheDocument();

    rerender(
      <RequestTypeScopeGuide requestType="PROGRAM_INFO" targetType="PROGRAM" />,
    );
    expect(
      screen.getByText('Nội dung thay đổi — Thông tin chương trình'),
    ).toBeInTheDocument();
    expect(screen.getByText('Tên chương trình đào tạo')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Tổng số tín chỉ, tín chỉ bắt buộc\/tự chọn và số học kỳ/,
      ),
    ).toBeInTheDocument();
  });

  it('adapts OUTCOME guidance based on whether targetType is PROGRAM or COURSE', () => {
    const { rerender } = render(
      <RequestTypeScopeGuide requestType="OUTCOME" targetType="PROGRAM" />,
    );
    expect(
      screen.getByText(/Ma trận ánh xạ Học phần – PLO/),
    ).toBeInTheDocument();

    rerender(
      <RequestTypeScopeGuide requestType="OUTCOME" targetType="COURSE" />,
    );
    expect(
      screen.getByText(/Thêm, sửa, xóa chuẩn đầu ra học phần \(CLO\)/),
    ).toBeInTheDocument();
  });
});
