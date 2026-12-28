import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { ConfigProvider } from 'antd';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  FinalApprovalPreview,
  FinalApprovalProgram,
} from '../api/changeRequests';
import { COURSE_CHANGE_NOTICE } from '../constants/courseChangeNotice';
import { CHANGE_REQUEST_QUERY_KEYS } from '../hooks/useChangeRequests';
import { renderRequestPage } from '../testRender';
import { FinalApprovalPage } from './FinalApprovalPage';

const PREVIEW_URL = '/api/change-requests/r1/final-approval';
const SEMESTER = {
  id: 's1',
  semesterCode: '2026-2027-2',
  academicYear: '2026-2027',
  termInYear: 2,
  startDate: '2027-01-18',
  startDateEstimated: false,
};
const STARTED_SEMESTER = {
  ...SEMESTER,
  id: 'started',
  semesterCode: '2026-2027-1',
  termInYear: 1,
  startDate: '2026-09-02',
};
const ANOTHER_STARTED_SEMESTER = {
  ...STARTED_SEMESTER,
  id: 'earlier',
  semesterCode: '2025-2026-2',
  academicYear: '2025-2026',
  termInYear: 2,
  startDate: '2026-01-19',
};

const PROGRAM: FinalApprovalProgram = {
  programId: 'p1',
  programCode: 'CT01',
  baseVersionId: 'v1',
  baseVersionNumber: '1.0',
  nextVersionNumber: '1.1',
  consistencyIssues: [],
  syllabusIssues: [],
  droppedCloLinks: 0,
};

const COHORT = {
  id: 'k25',
  cohortCode: 'K25',
  intakeYear: 2025,
};

const preview = (
  patch: Partial<FinalApprovalPreview> = {},
): FinalApprovalPreview => ({
  requestId: 'r1',
  requestCode: 'DX-2026-0001',
  requestType: 'SYLLABUS_CONTENT',
  kind: 'SYLLABUS',
  stale: false,
  affectedPrograms: [],
  copyIssues: [],
  authoredLabels: [],
  canAssignCohorts: false,
  canAllowPastSemester: false,
  hasGradingChanges: false,
  effectiveSemester: null,
  targetCohorts: [],
  ...patch,
});

function renderPage(
  data: FinalApprovalPreview | null,
  writeResponse?: Parameters<typeof renderRequestPage>[0]['writeResponse'],
  extraReads: Record<string, unknown> = {},
) {
  return renderRequestPage({
    path: '/change-requests/:requestId/final-approval',
    entry: '/change-requests/r1/final-approval',
    element: (
      <ConfigProvider theme={{ token: { motion: false } }}>
        <FinalApprovalPage />
      </ConfigProvider>
    ),
    reads: {
      ...(data ? { [PREVIEW_URL]: data } : {}),
      '/api/change-requests/r2/final-approval': preview({
        requestId: 'r2',
        requestCode: 'DX-2026-0002',
      }),
      '/api/semesters': [SEMESTER, STARTED_SEMESTER, ANOTHER_STARTED_SEMESTER],
      '/api/cohorts': [COHORT],
      ...extraReads,
    },
    writeResponse,
    extraRoutes: [
      { path: '/change-requests/:requestId', element: <p>Chi tiết đề xuất</p> },
    ],
  });
}

beforeEach(() => vi.setSystemTime(new Date('2026-12-01T00:00:00Z')));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('FinalApprovalPage', () => {
  it('warns that released versions keep their snapshot for a course relation request', async () => {
    renderPage(preview({ requestType: 'COURSE_RELATION', kind: 'AUTHORED' }));
    expect(await screen.findByText(COURSE_CHANGE_NOTICE)).toBeInTheDocument();
  });

  it('shows no snapshot warning for a curriculum request', async () => {
    renderPage(preview({ requestType: 'CURRICULUM', kind: 'PROGRAM_VERSION' }));
    await screen.findByRole('heading', { name: 'Phê duyệt cuối và ban hành' });
    expect(screen.queryByText(COURSE_CHANGE_NOTICE)).toBeNull();
  });

  it('links back to the request above the page title', async () => {
    renderPage(preview());
    const back = await screen.findByRole('link', {
      name: 'Đề xuất DX-2026-0001',
    });
    expect(back).toHaveAttribute('href', '/change-requests/r1');
    expect(
      screen.getByRole('heading', { name: 'Phê duyệt cuối và ban hành' }),
    ).toBeInTheDocument();
  });

  it('sends the decision after the confirmation and returns to the request (US-072)', async () => {
    const { writes } = renderPage(preview());
    fireEvent.change(await screen.findByLabelText('Văn bản phê duyệt'), {
      target: { value: 'QĐ-123/ĐHBK' },
    });
    fireEvent.mouseDown(screen.getByLabelText('Học kỳ hiệu lực'));
    fireEvent.click(await screen.findByText('2026-2027-2 · 2027-01-18'));
    const date = screen.getByLabelText('Ngày phê duyệt');
    fireEvent.mouseDown(date);
    fireEvent.change(date, { target: { value: '01/09/2026' } });
    fireEvent.keyDown(date, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt cuối' }));

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText('Chấp thuận và ban hành?'),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Phê duyệt cuối' }),
    );
    await screen.findByText('Chi tiết đề xuất');
    expect(writes).toHaveLength(1);
    expect(writes[0].url).toBe('/api/change-requests/r1/final-approve');
    expect(writes[0].body).toMatchObject({
      cohortIds: [],
      decisionNumber: 'QĐ-123/ĐHBK',
      signedDate: '2026-09-01',
      effectiveSemesterId: 's1',
    });
  });

  it('does not carry a signed PDF or decision number to a different request', async () => {
    const { router, writes } = renderPage(preview());
    fireEvent.change(await screen.findByLabelText('Văn bản phê duyệt'), {
      target: { value: 'QĐ-1' },
    });
    const file = new File(['%PDF-1.4'], 'quyet-dinh-1.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await screen.findByText('Chờ tải lên khi xác nhận phê duyệt');
    await act(async () => {
      await router.navigate('/change-requests/r2/final-approval');
    });
    await screen.findByText('Đề xuất DX-2026-0002');
    expect(screen.queryByText('quyet-dinh-1.pdf')).toBeNull();
    expect(screen.queryByText('Chờ tải lên khi xác nhận phê duyệt')).toBeNull();
    expect(screen.getByLabelText('Văn bản phê duyệt')).toHaveValue('');
    expect(writes).toEqual([]);
  });

  it('keeps the file editable and stops approval when the PDF upload fails', async () => {
    const { writes } = renderPage(
      preview({ effectiveSemester: SEMESTER }),
      () => Response.json({ message: 'Tệp PDF không hợp lệ' }, { status: 400 }),
    );
    const date = await screen.findByLabelText('Ngày phê duyệt');
    fireEvent.mouseDown(date);
    fireEvent.change(date, { target: { value: '01/09/2026' } });
    fireEvent.keyDown(date, { key: 'Enter' });
    const file = new File(['invalid'], 'loi.pdf', { type: 'application/pdf' });
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await screen.findByText('Chờ tải lên khi xác nhận phê duyệt');
    fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt cuối' }));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() =>
      expect(within(dialog).getByText(/Tệp loi.pdf sẽ được lưu/)).toBeVisible(),
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Phê duyệt cuối' }),
    );
    await screen.findByText('Tệp PDF không hợp lệ');
    expect(writes.map((write) => write.url)).toEqual([
      '/api/change-requests/r1/documents',
    ]);
    await waitFor(() =>
      expect(document.querySelector('input[type="file"]')).toBeEnabled(),
    );
  });

  it('locks confirmation during upload and reuses the document after an approval failure', async () => {
    let attempts = 0;
    const { writes } = renderPage(
      preview({ effectiveSemester: SEMESTER }),
      ({ url }) => {
        if (url.endsWith('/final-approve') && ++attempts === 1) {
          return Response.json(
            { message: 'Không thể ban hành' },
            { status: 409 },
          );
        }
      },
    );
    const date = await screen.findByLabelText('Ngày phê duyệt');
    fireEvent.mouseDown(date);
    fireEvent.change(date, { target: { value: '01/09/2026' } });
    fireEvent.keyDown(date, { key: 'Enter' });
    const file = new File(['decision'], 'quyet-dinh.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await screen.findByText('Chờ tải lên khi xác nhận phê duyệt');

    const approveButton = screen.getByRole('button', {
      name: 'Phê duyệt cuối',
    });
    fireEvent.click(approveButton);
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', {
      name: 'Phê duyệt cuối',
    });
    let finishUpload!: (value: Response) => void;
    const uploadResponse = new Promise<Response>((resolve) => {
      finishUpload = resolve;
    });
    const upload = vi.fn(
      (_input: RequestInfo | URL, _init?: RequestInit) => uploadResponse,
    );
    vi.mocked(fetch).mockImplementationOnce(upload);
    fireEvent.click(confirm);
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(upload).toHaveBeenCalledOnce();
    const [url, init] = upload.mock.calls[0];
    expect(url).toBe('/api/change-requests/r1/documents');
    const form = init?.body as FormData;
    expect(form.get('documentType')).toBe('APPROVAL_DECISION');
    expect(form.get('file')).toMatchObject({
      name: file.name,
      type: file.type,
    });
    expect(attempts).toBe(0);
    finishUpload(Response.json({ id: 'doc1' }));
    await screen.findByText('Không thể ban hành');
    expect(screen.getByText('Đã đính kèm quyet-dinh.pdf')).toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toBeNull();
    await waitFor(() =>
      expect(approveButton).not.toHaveClass('ant-btn-loading'),
    );
    fireEvent.click(approveButton);
    const retry = await screen.findByRole('dialog');
    fireEvent.click(
      within(retry).getByRole('button', { name: /Phê duyệt cuối/ }),
    );
    await screen.findByText('Chi tiết đề xuất');
    expect(writes.map(({ url }) => url)).toEqual(
      Array(2).fill('/api/change-requests/r1/final-approve'),
    );
    expect(writes[1].body).toMatchObject({ decisionNumber: null });
  });

  it('blocks an undated proposed semester before a signed document can be uploaded', async () => {
    const { writes } = renderPage(
      preview({
        effectiveSemester: { ...SEMESTER, id: 'undated', startDate: null },
      }),
    );
    const approve = await screen.findByRole('button', {
      name: 'Phê duyệt cuối',
    });
    expect(approve).toBeDisabled();
    expect(
      screen.getByText(/Học kỳ đề xuất chưa có ngày bắt đầu/),
    ).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByLabelText('Học kỳ hiệu lực'));
    fireEvent.click(await screen.findByText('2026-2027-2 · 2027-01-18'));
    await waitFor(() => expect(approve).toBeEnabled());
    expect(writes).toEqual([]);
  });

  it('cannot be approved while the base has moved', async () => {
    renderPage(preview({ stale: true }));
    expect(
      await screen.findByRole('button', { name: 'Phê duyệt cuối' }),
    ).toBeDisabled();
  });

  it('starts unchecked and blocks approval on the semester start date in Vietnam', async () => {
    vi.setSystemTime(new Date('2026-09-01T18:00:00Z'));
    renderPage(
      preview({
        effectiveSemester: STARTED_SEMESTER,
        canAllowPastSemester: true,
      }),
    );
    expect(
      await screen.findByText('Học kỳ đã chọn đã bắt đầu'),
    ).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(
      screen.getByRole('button', { name: 'Phê duyệt cuối' }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Phê duyệt cuối' }),
      ).toBeEnabled(),
    );
  });

  it('requires a fresh confirmation when switching to a started semester', async () => {
    vi.setSystemTime(new Date('2026-09-03T00:00:00Z'));
    renderPage(
      preview({ effectiveSemester: SEMESTER, canAllowPastSemester: true }),
    );
    await screen.findByLabelText('Học kỳ hiệu lực');
    expect(
      screen.queryByText('Học kỳ đã chọn đã bắt đầu'),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByLabelText('Học kỳ hiệu lực'));
    fireEvent.click(await screen.findByText('2026-2027-1 · 2026-09-02'));
    await screen.findByText('Học kỳ đã chọn đã bắt đầu');
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    fireEvent.mouseDown(screen.getByLabelText('Học kỳ hiệu lực'));
    fireEvent.click(await screen.findByText('2025-2026-2 · 2026-01-19'));
    expect(checkbox).not.toBeChecked();
    expect(screen.getByText('Học kỳ đã chọn đã bắt đầu')).toBeInTheDocument();
  });

  it.each([
    {
      consistencyIssues: [
        {
          code: 'REQUISITE_CYCLE',
          severity: 'ERROR',
          message: 'Có vòng lặp tiên quyết',
          semester: null,
          itemId: null,
          groupId: null,
        },
      ],
    },
    {
      syllabusIssues: [
        {
          courseId: 'c1',
          courseCode: 'IT101',
          code: 'MISSING_SYLLABUS',
          details: [],
        },
      ],
    },
  ] satisfies Partial<FinalApprovalProgram>[])(
    'warns without blocking approval when an affected program has consistency or syllabus issues',
    async (issues) => {
      renderPage(
        preview({
          affectedPrograms: [
            PROGRAM,
            { ...PROGRAM, ...issues, programId: 'p2', programCode: 'CT02' },
          ],
        }),
      );
      expect(
        await screen.findByText(/chỉ nhắc nhở, không chặn phê duyệt/),
      ).toBeInTheDocument();
      expect(screen.getByText('CT01').closest('tr')).toHaveTextContent('Đạt');
      expect(screen.getByText('CT02').closest('tr')).toHaveTextContent(
        'Cảnh báo (không chặn)',
      );
      expect(
        screen.getByRole('button', { name: 'Phê duyệt cuối' }),
      ).toBeEnabled();
    },
  );

  it('keeps a long list of missing syllabi out of the table and available on demand', async () => {
    const syllabusIssues: FinalApprovalProgram['syllabusIssues'] = Array.from(
      { length: 75 },
      (_, i) => ({
        courseId: `course-${i}`,
        courseCode: `IT${i}`,
        code: 'MISSING_SYLLABUS',
        details: [],
      }),
    );
    renderPage(preview({ affectedPrograms: [{ ...PROGRAM, syllabusIssues }] }));
    const details = await screen.findByRole('button', {
      name: 'Xem 75 mục của CT01',
    });
    expect(screen.queryByText(/IT74/)).not.toBeInTheDocument();
    fireEvent.click(details);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByText(/IT74/)).toBeNull();
    fireEvent.change(
      within(dialog).getByLabelText('Tìm nội dung cần kiểm tra', {
        selector: 'input',
      }),
      { target: { value: 'IT74' } },
    );
    expect(
      within(dialog).getByText('IT74: Chưa có đề cương'),
    ).toBeInTheDocument();
  });

  it('blocks missing reviews before upload and identifies each program', async () => {
    const { writes } = renderPage(
      preview({ unreviewedProgramCodes: ['CT01', 'CT02'] }),
    );
    expect(await screen.findByText(/CT01, CT02/)).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Phê duyệt cuối' }),
    ).toBeDisabled();
    expect(writes).toEqual([]);
  });

  it('rejects a semester earlier than a pending base even if it is in the future', async () => {
    renderPage(
      preview({ effectiveSemester: SEMESTER, earliestStartDate: '2027-08-01' }),
    );
    expect(await screen.findByText(/01\/08\/2027/)).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Phê duyệt cuối' }),
    ).toBeDisabled();
  });

  it('identifies a conflicting program, allows opt-in replacement or release without the proposed cohort', async () => {
    const { writes } = renderPage(
      preview({
        canAssignCohorts: true,
        affectedPrograms: [PROGRAM],
        targetCohorts: [COHORT],
        effectiveSemester: SEMESTER,
        assignmentStarts: [
          {
            assignmentId: 'a1',
            fromSemesterId: SEMESTER.id,
            programId: PROGRAM.programId,
            cohortId: COHORT.id,
            programCode: 'CT01',
            startDate: SEMESTER.startDate,
          },
        ],
      }),
    );
    expect(await screen.findByText('K25 · Đang học')).toBeVisible();
    const button = screen.getByRole('button', { name: 'Phê duyệt cuối' });
    expect(button).toBeDisabled();

    // Ticking the explicit replacement checkbox unlocks approval for urgent same-semester update.
    const replaceCheckbox = screen.getByRole('checkbox', {
      name: /Thay thế phiên bản cũ/,
    });
    fireEvent.click(replaceCheckbox);
    await waitFor(() => expect(button).toBeEnabled());

    // Removing the conflicting cohort clears the conflict and reverts to release-only.
    fireEvent.click(
      document.querySelector('.ant-select-selection-item-remove')!,
    );
    await waitFor(() => expect(button).toBeEnabled());
    expect(
      screen.getByText(/Chỉ ban hành phiên bản, chưa gán khóa/),
    ).toBeVisible();
    expect(writes).toEqual([]);
  });

  it('blocks approval when a selected cohort intake year is later than the chosen semester', async () => {
    renderPage(
      preview({
        canAssignCohorts: true,
        affectedPrograms: [PROGRAM],
        kind: 'PROGRAM_VERSION',
        targetCohorts: [{ id: 'k27', cohortCode: 'K2027', intakeYear: 2027 }],
        effectiveSemester: STARTED_SEMESTER,
        canAllowPastSemester: true,
      }),
    );
    expect(
      await screen.findByText(
        'Học kỳ hiệu lực sớm hơn năm tuyển sinh của khóa',
      ),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Phê duyệt cuối' }),
    ).toBeDisabled();
  });

  it('filters multi-program syllabus assignments to only programs the cohort actively follows', async () => {
    renderPage(
      preview({
        canAssignCohorts: true,
        kind: 'SYLLABUS',
        affectedPrograms: [
          PROGRAM,
          { ...PROGRAM, programId: 'p2', programCode: 'CT02' },
        ],
        targetCohorts: [COHORT],
        effectiveSemester: SEMESTER,
        assignmentStarts: [
          {
            assignmentId: 'p1-old',
            fromSemesterId: 's0',
            programId: 'p1',
            programCode: 'CT01',
            cohortId: COHORT.id,
            startDate: '2026-09-01',
          },
          {
            assignmentId: 'p2-later',
            fromSemesterId: 's2',
            programId: 'p2',
            programCode: 'CT02',
            cohortId: COHORT.id,
            startDate: '2027-09-01',
          },
        ],
        assignedCohortIds: [COHORT.id],
        enrolledProgramCohorts: [{ programId: 'p1', cohortId: COHORT.id }],
      }),
    );
    expect(await screen.findByRole('row', { name: /CT01.*K25/ })).toBeVisible();
    expect(
      screen.getByRole('row', { name: /CT02.*Không gán khóa/ }),
    ).toBeVisible();
  });

  it('binds replacement consent to the conflict IDs and skips unassigned cohorts', async () => {
    const data = preview({
      canAssignCohorts: true,
      affectedPrograms: [PROGRAM],
      effectiveSemester: SEMESTER,
      targetCohorts: [
        COHORT,
        { ...COHORT, id: 'skipped', cohortCode: 'K-other' },
      ],
      assignmentStarts: [
        {
          assignmentId: 'a1',
          fromSemesterId: SEMESTER.id,
          programId: 'p1',
          cohortId: COHORT.id,
          programCode: 'CT01',
          startDate: SEMESTER.startDate,
        },
      ],
    });
    const { writes, client } = renderPage(data);
    const replace = await screen.findByRole('checkbox', {
      name: /Thay thế phiên bản cũ/,
    });
    fireEvent.click(replace);
    const date = screen.getByLabelText('Ngày phê duyệt');
    fireEvent.mouseDown(date);
    fireEvent.change(date, { target: { value: '01/09/2026' } });
    fireEvent.keyDown(date, { key: 'Enter' });
    const approve = screen.getByRole('button', { name: 'Phê duyệt cuối' });
    fireEvent.click(approve);
    const dialog = within(await screen.findByRole('dialog'));
    await waitFor(() =>
      expect(
        dialog.getByRole('row', { name: /CT01.*K25.*Đổi sang bản mới/ }),
      ).toBeVisible(),
    );
    expect(dialog.getByText(/Bỏ qua K-other/)).toBeVisible();
    act(() => {
      client.setQueryData(CHANGE_REQUEST_QUERY_KEYS.finalApproval('r1'), {
        ...data,
        assignmentStarts: data.assignmentStarts!.map((row) => ({
          ...row,
          assignmentId: 'a2',
        })),
      });
    });
    await waitFor(() =>
      expect(
        dialog.getByRole('button', { name: 'Phê duyệt cuối' }),
      ).toBeDisabled(),
    );
    fireEvent.click(dialog.getByRole('button', { name: 'Hủy' }));
    expect(replace).not.toBeChecked();
    expect(writes).toEqual([]);
    fireEvent.click(replace);
    fireEvent.click(approve);
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Phê duyệt cuối',
      }),
    );
    await waitFor(() =>
      expect(writes[0]?.body).toMatchObject({
        cohortIds: ['k25'],
        replaceSameSemesterAssignments: true,
        expectedReplacedAssignmentIds: ['a2'],
      }),
    );
  });

  it('prefills effectiveSemesterId and cohortIds from the request proposal', async () => {
    const { writes } = renderPage(
      preview({
        canAssignCohorts: true,
        assignmentStarts: ['p1', 'p2'].map((programId) => ({
          programId,
          assignmentId: programId + '-old',
          fromSemesterId: 's0',
          programCode: programId,
          cohortId: COHORT.id,
          startDate: '2026-09-01',
        })),
        impactRevision: 'a'.repeat(64),
        affectedPrograms: [
          PROGRAM,
          { ...PROGRAM, programId: 'p2', programCode: 'CT02' },
        ],
        effectiveSemester: SEMESTER,
        targetCohorts: [COHORT],
      }),
    );
    fireEvent.change(await screen.findByLabelText('Văn bản phê duyệt'), {
      target: { value: 'QĐ-456/ĐHBK' },
    });
    const date = screen.getByLabelText('Ngày phê duyệt');
    fireEvent.mouseDown(date);
    fireEvent.change(date, { target: { value: '01/09/2026' } });
    fireEvent.keyDown(date, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt cuối' }));

    const dialog = await screen.findByRole('dialog');
    await waitFor(() =>
      expect(
        within(dialog).getByRole('row', { name: /CT02.*K25/ }),
      ).toBeVisible(),
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Phê duyệt cuối' }),
    );
    await screen.findByText('Chi tiết đề xuất');
    expect(writes[0].body).toMatchObject({
      expectedImpactRevision: 'a'.repeat(64),
      effectiveSemesterId: 's1',
      cohortIds: ['k25'],
    });
  });

  it('shows only the links absent from the proposed syllabus and the true old assignment version', async () => {
    renderPage(
      preview({
        affectedPrograms: [{ ...PROGRAM, droppedCloLinks: 1 }],
        canAssignCohorts: true,
        effectiveSemester: SEMESTER,
        targetCohorts: [COHORT],
        assignmentStarts: [
          {
            assignmentId: 'a',
            programId: 'p1',
            programCode: 'CT01',
            cohortId: 'k25',
            fromSemesterId: 's1',
            startDate: SEMESTER.startDate,
          },
        ],
      }),
      undefined,
      {
        '/api/semesters/s1/detail': {
          cohortAssignments: [{ id: 'a', versionNumber: '0.9' }],
        },
        '/api/change-requests/r1': {
          workspace: { kind: 'SYLLABUS', courseId: 'c', copyId: 'new' },
        },
        '/api/courses/c/syllabus?requestId=r1': {
          draft: { id: 'new', clos: [{ cloCode: 'CLO1' }] },
        },
        '/api/program-versions/v1/clo-plo-matrix': {
          version: { id: 'v1' },
          plos: [{ id: 'p', ploCode: 'PLO3' }],
          rows: [
            {
              itemId: 'i',
              course: { id: 'c', courseCode: 'IT001' },
              clos: [
                { id: 'a', cloCode: 'CLO1' },
                { id: 'b', cloCode: 'CLO2' },
              ],
              links: [
                { cloId: 'a', ploId: 'p' },
                { cloId: 'b', ploId: 'p' },
              ],
            },
          ],
        },
      },
    );
    expect(await screen.findByText(/v0.9 \(từ HK 2026-2027-2\)/)).toBeVisible();
    fireEvent.click(
      screen.getByRole('button', { name: 'Xem liên kết sẽ mất của CT01' }),
    );
    await waitFor(() => expect(screen.getByText('CLO2 → PLO3')).toBeVisible());
    expect(screen.queryByText('CLO1 → PLO3')).toBeNull();
  });

  it('reviews 30 programs and 90 pairs without filtering the confirmed scope', async () => {
    const affectedPrograms = Array.from({ length: 30 }, (_, i) => ({
      ...PROGRAM,
      programId: 'p' + i,
      programCode: 'DUT-' + (i + 1),
      baseVersionNumber: '10.0',
      nextVersionNumber: '10.1',
      droppedCloLinks: 2,
    }));
    const targetCohorts = ['K24', 'K25', 'K26'].map((cohortCode) => ({
      ...COHORT,
      id: cohortCode,
      cohortCode,
    }));
    const { writes } = renderPage(
      preview({
        effectiveSemester: SEMESTER,
        canAssignCohorts: true,
        affectedPrograms,
        targetCohorts,
        assignmentStarts: affectedPrograms.flatMap(
          ({ programId, programCode }) =>
            targetCohorts.map(({ id }) => ({
              programId,
              programCode,
              cohortId: id,
              assignmentId: programId + id,
              fromSemesterId: 'old',
              startDate: '2026-09-01',
            })),
        ),
      }),
    );
    const label = 'Tìm theo mã CTĐT hoặc khóa áp dụng';
    const table = within(await screen.findByRole('region', { name: label }));
    expect(screen.getByText('30 CTĐT nâng phiên bản')).toBeVisible();
    expect(screen.getByText('90 cặp CTĐT – Khóa áp dụng')).toBeVisible();
    expect(table.getAllByText(/^DUT-/)).toHaveLength(6);
    expect(
      table.getByRole('row', { name: /DUT-1 .*10.0.*10.1.*K24.*K25.*K26/ }),
    ).toHaveTextContent('Mất 2 liên kết CLO–PLO');
    fireEvent.click(table.getByTitle('5'));
    expect(table.getByText('DUT-30')).toBeVisible();
    fireEvent.change(table.getByLabelText(label, { selector: 'input' }), {
      target: { value: 'dut-14' },
    });
    expect(table.getAllByText(/^DUT-/)).toHaveLength(1);
    expect(table.getByText('DUT-14')).toBeVisible();
    const date = screen.getByLabelText('Ngày phê duyệt');
    fireEvent.mouseDown(date);
    fireEvent.change(date, { target: { value: '01/09/2026' } });
    fireEvent.keyDown(date, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt cuối' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText('90 cặp CTĐT – Khóa áp dụng')).toBeInTheDocument();
    expect(dialog.getAllByText(/^DUT-/)).toHaveLength(6);
    expect(
      dialog.getByText(/Tổng cộng 60 liên kết CLO–PLO/),
    ).toBeInTheDocument();
    expect(
      dialog.getByText(/Không thể xóa sau khi ban hành/),
    ).toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it("shows the server's reason and a way back when the preview cannot load", async () => {
    renderPage(null);
    // The stub answers an unknown read with 404 { message: 'Not found' }.
    expect(await screen.findByText('Not found')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Về đề xuất' })).toHaveAttribute(
        'href',
        '/change-requests/r1',
      ),
    );
  });

  it('uses refetched targetCohorts instead of stale AntD Form initialValues when approving (P0-1)', async () => {
    const initial = preview({
      canAssignCohorts: true,
      kind: 'PROGRAM_VERSION',
      affectedPrograms: [PROGRAM],
      effectiveSemester: SEMESTER,
      targetCohorts: [],
      impactRevision: 'rev-1',
    });
    const { writes, client } = renderPage(initial);
    await screen.findByText('Chỉ ban hành phiên bản, chưa gán khóa');

    act(() => {
      client.setQueryData(CHANGE_REQUEST_QUERY_KEYS.finalApproval('r1'), {
        ...initial,
        targetCohorts: [COHORT],
        impactRevision: 'rev-2',
      });
    });

    await screen.findByText('1 cặp CTĐT – Khóa áp dụng');
    const date = screen.getByLabelText('Ngày phê duyệt');
    fireEvent.mouseDown(date);
    fireEvent.change(date, { target: { value: '01/09/2026' } });
    fireEvent.keyDown(date, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt cuối' }));

    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.click(
      dialog.getByRole('button', { name: 'Phê duyệt cuối' }),
    );
    await screen.findByText('Chi tiết đề xuất');
    expect(writes).toHaveLength(1);
    expect(writes[0].body).toMatchObject({
      effectiveSemesterId: 's1',
      cohortIds: ['k25'],
      expectedImpactRevision: 'rev-2',
    });
  });

  it('detects assignmentStarts schedule changes (fromSemesterId/startDate/statusRevision) while confirmation modal is open (P0-4)', async () => {
    const baseData = preview({
      canAssignCohorts: true,
      kind: 'SYLLABUS',
      affectedPrograms: [PROGRAM],
      effectiveSemester: SEMESTER,
      targetCohorts: [COHORT],
      impactRevision: 'rev-1',
      assignmentStarts: [
        {
          assignmentId: 'a1',
          fromSemesterId: 's0',
          programId: PROGRAM.programId,
          cohortId: COHORT.id,
          programCode: 'CT01',
          startDate: '2026-09-01',
          statusRevision: 1,
        } as FinalApprovalPreview['assignmentStarts'] extends
          | (infer U)[]
          | undefined
          ? U & { statusRevision: number }
          : never,
      ],
    });
    const { client, writes } = renderPage(baseData);
    await screen.findByText('1 cặp CTĐT – Khóa áp dụng');

    const date = screen.getByLabelText('Ngày phê duyệt');
    fireEvent.mouseDown(date);
    fireEvent.change(date, { target: { value: '01/09/2026' } });
    fireEvent.keyDown(date, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt cuối' }));

    const dialog = within(await screen.findByRole('dialog'));
    expect(
      dialog.getByRole('button', { name: 'Phê duyệt cuối' }),
    ).toBeEnabled();

    act(() => {
      client.setQueryData(CHANGE_REQUEST_QUERY_KEYS.finalApproval('r1'), {
        ...baseData,
        assignmentStarts: [
          {
            ...baseData.assignmentStarts![0],
            statusRevision: 2,
          },
        ],
      });
    });

    await waitFor(() =>
      expect(
        dialog.getByRole('button', { name: 'Phê duyệt cuối' }),
      ).toBeDisabled(),
    );
    expect(
      dialog.getByText(/Danh sách CTĐT bị ảnh hưởng vừa thay đổi/),
    ).toBeVisible();
    expect(writes).toEqual([]);
  });

  it('resets conflict replacement consent when conflict disappears and reappears or impactRevision changes (P1-1)', async () => {
    const conflictData = preview({
      canAssignCohorts: true,
      kind: 'PROGRAM_VERSION',
      affectedPrograms: [PROGRAM],
      effectiveSemester: SEMESTER,
      targetCohorts: [COHORT],
      impactRevision: 'rev-1',
      assignmentStarts: [
        {
          assignmentId: 'a1',
          fromSemesterId: SEMESTER.id,
          programId: PROGRAM.programId,
          cohortId: COHORT.id,
          programCode: 'CT01',
          startDate: SEMESTER.startDate,
        },
      ],
    });
    const { client } = renderPage(conflictData);
    const checkbox = await screen.findByRole('checkbox', {
      name: /Thay thế phiên bản cũ/,
    });
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    // Conflict disappears
    act(() => {
      client.setQueryData(CHANGE_REQUEST_QUERY_KEYS.finalApproval('r1'), {
        ...conflictData,
        assignmentStarts: [],
      });
    });
    await waitFor(() =>
      expect(
        screen.queryByRole('checkbox', { name: /Thay thế phiên bản cũ/ }),
      ).not.toBeInTheDocument(),
    );

    // Same conflict reappears with same assignmentId and same impactRevision -> must NOT auto-check
    act(() => {
      client.setQueryData(
        CHANGE_REQUEST_QUERY_KEYS.finalApproval('r1'),
        conflictData,
      );
    });
    const reappearedCheckbox = await screen.findByRole('checkbox', {
      name: /Thay thế phiên bản cũ/,
    });
    expect(reappearedCheckbox).not.toBeChecked();

    // Check again, then bump impactRevision -> must reset consent
    fireEvent.click(reappearedCheckbox);
    expect(reappearedCheckbox).toBeChecked();
    act(() => {
      client.setQueryData(CHANGE_REQUEST_QUERY_KEYS.finalApproval('r1'), {
        ...conflictData,
        impactRevision: 'rev-2',
      });
    });
    await waitFor(() => expect(reappearedCheckbox).not.toBeChecked());
  });

  it('blocks approval and shows retry alert when preview refetch fails after a 409 error (P1-2)', async () => {
    const { writes } = renderPage(
      preview({ effectiveSemester: SEMESTER, impactRevision: 'rev-1' }),
      () => Response.json({ message: 'Xung đột trạng thái' }, { status: 409 }),
    );
    const date = await screen.findByLabelText('Ngày phê duyệt');
    fireEvent.mouseDown(date);
    fireEvent.change(date, { target: { value: '01/09/2026' } });
    fireEvent.keyDown(date, { key: 'Enter' });

    const approveButton = screen.getByRole('button', {
      name: 'Phê duyệt cuối',
    });
    fireEvent.click(approveButton);
    const dialog = await screen.findByRole('dialog');

    // Make the next preview refetch fail with 403 while stale preview data remains on screen.
    const originalFetch = vi.mocked(fetch).getMockImplementation()!;
    let failPreview = true;
    vi.mocked(fetch).mockImplementation((input, init) => {
      if (String(input) === PREVIEW_URL && failPreview) {
        return Promise.resolve(
          Response.json(
            { message: 'Phiên bản xem trước đã hết hiệu lực' },
            { status: 403 },
          ),
        );
      }
      return originalFetch(input, init);
    });

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Phê duyệt cuối' }),
    );

    expect(
      await screen.findByText('Không thể tải lại bản xem trước phê duyệt cuối'),
    ).toBeVisible();
    expect(
      screen.getByText('Phiên bản xem trước đã hết hiệu lực'),
    ).toBeVisible();
    expect(approveButton).toBeDisabled();
    expect(writes).toHaveLength(1);

    failPreview = false;
    fireEvent.click(
      screen.getByRole('button', { name: 'Tải lại bản xem trước' }),
    );
    await waitFor(() => expect(approveButton).toBeEnabled());
  });
});
