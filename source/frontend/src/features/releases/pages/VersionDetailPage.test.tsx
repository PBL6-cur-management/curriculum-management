import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SEMESTER,
  json,
  renderReleasePage,
  versionDetail,
  type Write,
} from '../testRender';
import { VersionDetailPage } from './VersionDetailPage';

const URL = '/api/programs/p1/versions/v1';

function renderPage(
  detail: ReturnType<typeof versionDetail>,
  permissions = ['program.view', 'outcome.view'],
  writeResponse?: (write: Write) => Response | undefined,
) {
  return renderReleasePage({
    path: '/programs/:programId/versions/:versionId',
    entry: '/programs/p1/versions/v1',
    element: <VersionDetailPage />,
    permissions,
    reads: {
      [URL]: detail,
      '/api/semesters': [
        SEMESTER,
        {
          ...SEMESTER,
          id: 'past',
          semesterCode: '2010',
          startDate: '2020-09-01',
        },
        {
          ...SEMESTER,
          id: 'future',
          semesterCode: '4010',
          startDate: '2040-09-01',
        },
        { ...SEMESTER, id: 'empty', semesterCode: 'NO-DATE', startDate: null },
      ],
    },
    writeResponse,
    extraRoutes: [
      {
        path: '/programs/:programId/versions/:versionId/corrections/:correctionId',
        element: <p>Trang đính chính</p>,
      },
    ],
  });
}

async function selectSemester(option: string) {
  fireEvent.mouseDown(await screen.findByLabelText('Học kỳ hiệu lực mới'));
  fireEvent.click(
    await screen.findByText(option, {
      selector: '.ant-select-item-option-content',
    }),
  );
}
afterEach(() => vi.unstubAllGlobals());

describe('VersionDetailPage (MH-47)', () => {
  it('requires emergency consent and a nonblank reason before activating a pending version', async () => {
    const { writes, reads } = renderPage(
      versionDetail({ status: 'PENDING', canReschedule: true }),
      [],
      () => json(versionDetail()),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Đổi học kỳ hiệu lực' }),
    );
    await selectSemester('2010 · 2020-09-01 · Đã bắt đầu');
    const apply = await screen.findByRole('button', { name: 'Áp dụng ngay' });
    expect(apply).toBeDisabled();
    expect(screen.getByText('Đang hiệu lực NGAY LẬP TỨC')).toBeInTheDocument();
    expect(screen.getByText('Chuyển sang HK 2010')).toBeInTheDocument();
    expect(screen.getByText('không thể hoàn tác')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Chuyển luôn/ })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: /Áp dụng khẩn cấp/ }));
    fireEvent.click(apply);
    await screen.findByText('Nhập lý do đổi học kỳ.');
    expect(writes).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Lý do đổi học kỳ'), {
      target: { value: ' Cập nhật lịch ' },
    });
    fireEvent.click(apply);
    await screen.findByText('Đã đổi học kỳ và áp dụng ngay.');
    expect(writes).toEqual([
      {
        method: 'PATCH',
        url: URL + '/effective-semester',
        body: {
          reason: 'Cập nhật lịch',
          allowPastSemester: true,
          moveCohorts: true,
          effectiveSemesterId: 'past',
        },
      },
    ]);
    expect(reads.filter((url) => url === URL)).toHaveLength(2);
  });

  it('blocks started semesters when grading changes, but permits a future semester', async () => {
    const { writes } = renderPage(
      versionDetail({
        status: 'PENDING',
        canReschedule: true,
        hasGradingChanges: true,
      }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Đổi học kỳ hiệu lực' }),
    );
    await selectSemester('2010 · 2020-09-01 · Đã bắt đầu');
    await waitFor(() =>
      expect(
        screen.getByText(/không thể áp dụng cho học kỳ đã bắt đầu/),
      ).toBeVisible(),
    );
    expect(screen.queryByText(/BR-16/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled();
    expect(
      screen.queryByRole('checkbox', { name: /Áp dụng khẩn cấp/ }),
    ).toBeNull();
    await selectSemester('4010 · 2040-09-01 · Sắp tới');
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeEnabled();
    expect(writes).toEqual([]);
  });

  it('opens elective groups in the same historical version context without inline editing', async () => {
    renderPage(versionDetail({ status: 'HISTORICAL' }));
    expect(
      await screen.findByRole('link', { name: 'Nhóm tự chọn' }),
    ).toHaveAttribute('href', '/programs/p1/versions/v1/elective-groups');
    expect(
      screen.queryByRole('button', { name: 'Lưu' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Sửa thông tin' }),
    ).not.toBeInTheDocument();
  });
  it('shows the name and credits the version was released with and links each syllabus to the revision it pins (US-079 AC3)', async () => {
    renderPage(versionDetail());

    expect(
      await screen.findByText('Nhập môn lập trình (tên khi ban hành)'),
    ).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /Bản 1/ });
    expect(link).toHaveAttribute('href', '/courses/c1/syllabus?versionId=v1');
    expect(link).toHaveTextContent('đã thay bằng bản mới');
  });

  it('shows the decision, the semester, the cohorts and who released it', async () => {
    renderPage(versionDetail());

    expect(await screen.findByText('QĐ-100/2026')).toBeInTheDocument();
    expect(screen.getByText('01/09/2026')).toBeInTheDocument();
    expect(screen.getByText('2026-2027-2 · từ')).toBeInTheDocument();
    expect(screen.getByText('18/01/2027')).toBeInTheDocument();
    expect(screen.queryByText('Ngày ước lượng')).not.toBeInTheDocument();
    expect(screen.getByText('K2026')).toBeInTheDocument();
    expect(screen.getByText(/Phòng Đào tạo —/)).toBeInTheDocument();
  });

  it('links the request a version came from to its approval history (G-6)', async () => {
    renderPage(
      versionDetail({
        originRequest: { id: 'r9', requestCode: 'DX-2026-0009' },
      }),
      ['program.view', 'outcome.view', 'changeRequest.view'],
    );

    expect(
      await screen.findByRole('link', { name: 'DX-2026-0009' }),
    ).toHaveAttribute('href', '/change-requests/r9');
  });

  it('renders origin request code as plain text without changeRequest.view', async () => {
    renderPage(
      versionDetail({
        originRequest: { id: 'r9', requestCode: 'DX-2026-0009' },
      }),
      ['program.view'],
    );

    expect(await screen.findByText('DX-2026-0009')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'DX-2026-0009' }),
    ).not.toBeInTheDocument();
  });

  it('names a correction and what it corrects, and the one that corrected the version', async () => {
    renderPage(
      versionDetail({
        status: 'HISTORICAL',
        correctedBy: { id: 'v2', versionNumber: '1.1' },
        correctionOf: { id: 'v0', versionNumber: '0.9' },
        correctionReason: 'Sai mã học phần',
      }),
    );

    expect(
      await screen.findByText('Đã được đính chính bởi'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1.1' })).toHaveAttribute(
      'href',
      '/programs/p1/versions/v2',
    );
    expect(screen.getByText(/Sai mã học phần/)).toBeInTheDocument();
  });

  it('offers no editing at all to a reader, and no correction either', async () => {
    renderPage(versionDetail({ canCorrect: false }));

    await screen.findByText('QĐ-100/2026');
    expect(screen.queryByRole('button', { name: 'Đính chính' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Sửa|Thêm|Xóa/ })).toBeNull();
  });

  it('opens a correction once and moves to its page', async () => {
    const { writes } = renderPage(
      versionDetail({ canCorrect: true }),
      ['program.view'],
      () =>
        json(
          versionDetail({ id: 'd1', status: 'DRAFT', isCorrectionDraft: true }),
          201,
        ),
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Đính chính' }));

    expect(await screen.findByText('Trang đính chính')).toBeInTheDocument();
    expect(writes).toEqual([
      { method: 'POST', url: `${URL}/corrections`, body: undefined },
    ]);
  });

  it('continues an open correction instead of offering a second one', async () => {
    renderPage(
      versionDetail({
        canCorrect: true,
        openCorrection: { id: 'd1', versionNumber: null },
      }),
    );

    expect(
      await screen.findByRole('link', {
        name: 'Tiếp tục bản đính chính đang soạn',
      }),
    ).toHaveAttribute('href', '/programs/p1/versions/v1/corrections/d1');
    expect(screen.queryByRole('button', { name: 'Đính chính' })).toBeNull();
  });

  it('hides the outcome links from someone without outcome.view', async () => {
    renderPage(versionDetail(), ['program.view']);

    await screen.findByText('QĐ-100/2026');
    expect(screen.queryByRole('link', { name: 'PLO' })).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByRole('link', { name: 'Khung chương trình' }),
      ).toBeInTheDocument(),
    );
  });
});
