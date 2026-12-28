import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  COHORT,
  SEMESTER,
  cohortSchedule,
  json,
  renderReleasePage,
  selectReleaseOption,
  versionRef,
} from '../testRender';
import { CohortVersionAssignmentForm } from './CohortVersionAssignmentForm';

afterEach(() => vi.unstubAllGlobals());
function renderForm({ edit = false, stale = false, refused = false } = {}) {
  const saved = vi.fn();
  function Harness() {
    const [revision, setRevision] = useState('a'.repeat(64));
    return (
      <>
        <button onClick={() => setRevision('b'.repeat(64))}>
          Đổi revision nền
        </button>
        <CohortVersionAssignmentForm
          assignments={cohortSchedule({
            revision,
            ...(edit ? {} : { assignments: [] }),
          })}
          versions={[
            versionRef({ id: 'v2', versionNumber: '2.0' }),
            versionRef({ id: 'draft', status: 'DRAFT' }),
          ]}
          assignmentId={edit ? 'a1' : undefined}
          initialCohortId="k1"
          onCancel={vi.fn()}
          onSaved={saved}
        />
      </>
    );
  }
  const result = renderReleasePage({
    path: '/',
    entry: '/',
    element: <Harness />,
    reads: {
      '/api/cohorts': [COHORT],
      '/api/semesters': [
        SEMESTER,
        {
          ...SEMESTER,
          id: 's2',
          semesterCode: 'NEXT',
          startDate: '2027-06-01',
        },
        {
          ...SEMESTER,
          id: 'unknown',
          semesterCode: 'UNKNOWN',
          startDate: null,
        },
      ],
    },
    writeResponse: () =>
      refused
        ? json(
            {
              code: 'COHORT_VERSION_START_CONFLICT',
              message: 'Mốc học kỳ bị trùng.',
            },
            409,
          )
        : stale
          ? json(
              { code: 'ASSIGNMENT_STATE_CHANGED', message: 'Đã thay đổi' },
              409,
            )
          : json(cohortSchedule()),
  });
  return { ...result, saved };
}
async function createConfirmation() {
  await selectReleaseOption(
    'Phiên bản ban hành',
    '2.0 [Mới nhất] · QĐ-100/2026 · Hiệu lực từ HK 2026-2027-2',
  );
  await selectReleaseOption('Từ học kỳ', '2026-2027-2 · 2027-01-18');
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục xác nhận' }));
  const title = await screen.findByText('Xác nhận gán phiên bản', {
    selector: '.ant-modal-title',
  });
  return title.closest<HTMLElement>('[role=dialog]')!;
}
describe('CohortVersionAssignmentForm', () => {
  it('blocks assignment before the selected cohort intake year', async () => {
    const { writes } = renderReleasePage({
      path: '/',
      entry: '/',
      element: (
        <CohortVersionAssignmentForm
          assignments={cohortSchedule({ assignments: [] })}
          versions={[versionRef()]}
          initialCohortId="k1"
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      ),
      reads: {
        '/api/cohorts': [{ ...COHORT, cohortCode: 'K2028', intakeYear: 2028 }],
        '/api/semesters': [SEMESTER],
      },
    });
    await selectReleaseOption(
      'Phiên bản ban hành',
      '1.0 [Mới nhất] · QĐ-100/2026 · Hiệu lực từ HK 2026-2027-2',
    );
    await selectReleaseOption('Từ học kỳ', '2026-2027-2 · 2027-01-18');
    expect(
      await screen.findByText(/trước năm tuyển sinh của khóa K2028/),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Tiếp tục xác nhận' }),
    ).toBeDisabled();
    expect(writes).toEqual([]);
  });

  it('guides a duplicate to restore but allows a different version on a disabled start date', async () => {
    const row = cohortSchedule().assignments[0];
    const { writes } = renderReleasePage({
      path: '/',
      entry: '/',
      element: (
        <CohortVersionAssignmentForm
          assignments={cohortSchedule({
            assignments: [{ ...row, disabledAt: '2026-11-03T05:00:00Z' }],
          })}
          versions={[
            versionRef(),
            versionRef({ id: 'v2', versionNumber: '2.0' }),
          ]}
          initialCohortId="k1"
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      ),
      reads: { '/api/cohorts': [COHORT], '/api/semesters': [SEMESTER] },
      writeResponse: () => json(cohortSchedule()),
    });
    await selectReleaseOption(
      'Phiên bản ban hành',
      '1.0 [Mới nhất] · QĐ-100/2026 · Hiệu lực từ HK 2026-2027-2',
    );
    expect(
      await screen.findByText(/Khóa K2026.*1.0.*Khôi phục/),
    ).toBeInTheDocument();
    const submit = screen.getByRole('button', { name: 'Tiếp tục xác nhận' });
    expect(submit).toBeDisabled();
    expect(writes).toEqual([]);
    const dialog = await createConfirmation();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Xác nhận gán phiên bản' }),
    );
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      method: 'POST',
      url: '/api/programs/p1/cohort-versions',
      body: {
        cohortIds: ['k1'],
        programVersionId: 'v2',
        fromSemesterId: 's1',
        expectedRevision: 'a'.repeat(64),
      },
    });
  });

  it('requires both consents for restoring a historical version over an active start, then resets them on change', async () => {
    const row = cohortSchedule().assignments[0];
    const { writes } = renderReleasePage({
      path: '/',
      entry: '/',
      element: (
        <CohortVersionAssignmentForm
          assignments={cohortSchedule({
            assignments: [
              { ...row, disabledAt: '2026-11-03T05:00:00Z' },
              {
                ...row,
                id: 'a2',
                version: {
                  ...row.version,
                  id: 'v2',
                  versionNumber: '2.0',
                  status: 'ACTIVE',
                },
              },
            ],
          })}
          versions={[versionRef({ status: 'HISTORICAL' })]}
          initialCohortId="k1"
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      ),
      reads: {
        '/api/cohorts': [COHORT],
        '/api/semesters': [
          SEMESTER,
          {
            ...SEMESTER,
            id: 'next',
            semesterCode: 'NEXT',
            startDate: '2027-06-01',
          },
        ],
      },
      writeResponse: () => json(cohortSchedule()),
    });
    await selectReleaseOption(
      'Phiên bản ban hành',
      '1.0 [Lịch sử] · QĐ-100/2026 · Hiệu lực từ HK 2026-2027-2',
    );
    await selectReleaseOption('Từ học kỳ', '2026-2027-2 · 2027-01-18');
    const submit = screen.getByRole('button', { name: 'Tiếp tục xác nhận' });
    expect(
      await screen.findByText(/phiên bản lịch sử.*K2026.*v2.0/),
    ).toBeVisible();
    const replace = () =>
      screen.getByRole('checkbox', { name: /Thay thế các dòng/ });
    const restore = () =>
      screen.getByRole('checkbox', { name: /Khôi phục lại dòng/ });
    fireEvent.click(replace());
    expect(submit).toBeDisabled();
    fireEvent.click(restore());
    expect(submit).toBeEnabled();
    await selectReleaseOption('Từ học kỳ', 'NEXT · 2027-06-01');
    await waitFor(() =>
      expect(
        screen.queryByRole('checkbox', { name: /Thay thế các dòng/ }),
      ).toBeNull(),
    );
    expect(restore()).not.toBeChecked();
    await selectReleaseOption('Từ học kỳ', '2026-2027-2 · 2027-01-18');
    await waitFor(() => expect(replace()).not.toBeChecked());
    fireEvent.click(restore());
    fireEvent.click(replace());
    fireEvent.click(submit);
    const confirm = await screen.findByRole('button', {
      name: 'Xác nhận gán phiên bản',
    });
    const dialog = within(confirm.closest<HTMLElement>('[role=dialog]')!);
    expect(dialog.getByText(/Thay thế v2.0/)).toBeInTheDocument();
    expect(dialog.getByText('Khôi phục & đổi kỳ')).toBeInTheDocument();
    expect(writes).toEqual([]);
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(writes[0]?.body).toEqual({
        cohortIds: ['k1'],
        programVersionId: 'v1',
        fromSemesterId: 's1',
        expectedRevision: 'a'.repeat(64),
        replaceSameSemester: true,
        reactivateDisabled: true,
      }),
    );
  });

  it('blocks semester editing if the selected row has been disabled', async () => {
    const row = cohortSchedule().assignments[0];
    const { writes } = renderReleasePage({
      path: '/',
      entry: '/',
      element: (
        <CohortVersionAssignmentForm
          assignments={cohortSchedule({
            assignments: [{ ...row, disabledAt: '2026-11-03T05:00:00Z' }],
          })}
          versions={[versionRef()]}
          assignmentId={row.id}
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      ),
      reads: { '/api/cohorts': [COHORT], '/api/semesters': [SEMESTER] },
    });
    expect(
      await screen.findByText(/Dòng gán đã bị vô hiệu hóa.*Khôi phục/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Tiếp tục xác nhận' }),
    ).toBeDisabled();
    expect(screen.getByLabelText('Từ học kỳ')).toBeDisabled();
    expect(writes).toEqual([]);
  });
  it('keeps the editable form and choices after a non-stale server refusal', async () => {
    const { writes, saved } = renderForm({ refused: true });
    const dialog = await createConfirmation();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Xác nhận gán phiên bản' }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Tiếp tục xác nhận' }),
      ).toBeEnabled(),
    );
    expect(
      screen.getByLabelText('Phiên bản ban hành').closest('.ant-select'),
    ).toHaveTextContent(
      '2.0 [Mới nhất] · QĐ-100/2026 · Hiệu lực từ HK 2026-2027-2',
    );
    expect(screen.getAllByText('Mốc học kỳ bị trùng.').length).toBeGreaterThan(
      0,
    );
    expect(writes).toHaveLength(1);
    expect(saved).not.toHaveBeenCalled();
  });
  it('requires explicit version and semester; cancellation sends no request', async () => {
    const { writes } = renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục xác nhận' }));
    expect(
      await screen.findByText('Chọn phiên bản đã ban hành.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Chọn học kỳ có ngày bắt đầu.'),
    ).toBeInTheDocument();
    const dialog = await createConfirmation();
    expect(
      within(dialog).getByRole('row', { name: /K2026.*Gán mới/ }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Văn bản phê duyệt QĐ-100\/2026/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/kết quả tra cứu.*có thể thay đổi/),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Quay lại' }));
    expect(writes).toEqual([]);
  });
  it('POSTs only selected cohorts and the captured revision after confirmation', async () => {
    const { writes, saved } = renderForm();
    const dialog = await createConfirmation();
    expect(writes).toEqual([]);
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Xác nhận gán phiên bản' }),
    );
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(writes).toEqual([
      {
        method: 'POST',
        url: '/api/programs/p1/cohort-versions',
        body: {
          cohortIds: ['k1'],
          programVersionId: 'v2',
          fromSemesterId: 's1',
          expectedRevision: 'a'.repeat(64),
        },
      },
    ]);
  });
  it('PATCHes only the starting semester and revision, keeping pair identity read-only', async () => {
    const { writes, saved } = renderForm({ edit: true });
    expect(
      screen.queryByLabelText('Phiên bản ban hành'),
    ).not.toBeInTheDocument();
    await selectReleaseOption('Từ học kỳ', 'NEXT · 2027-06-01');
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục xác nhận' }));
    const title = await screen.findByText('Xác nhận sửa học kỳ áp dụng', {
      selector: '.ant-modal-title',
    });
    const dialog = title.closest<HTMLElement>('[role=dialog]')!;
    fireEvent.click(
      within(dialog).getByRole('button', {
        name: 'Xác nhận sửa học kỳ áp dụng',
      }),
    );
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(writes[0]).toEqual({
      method: 'PATCH',
      url: '/api/programs/p1/cohort-versions/a1',
      body: { fromSemesterId: 's2', expectedRevision: 'a'.repeat(64) },
    });
  });
  it('sends replacement consent on edit without changing the assigned pair', async () => {
    const row = cohortSchedule().assignments[0];
    const next = {
      ...SEMESTER,
      id: 'next',
      semesterCode: 'NEXT',
      startDate: '2027-06-01',
    };
    const { writes } = renderReleasePage({
      path: '/',
      entry: '/',
      element: (
        <CohortVersionAssignmentForm
          assignments={cohortSchedule({
            assignments: [
              row,
              {
                ...row,
                id: 'a2',
                fromSemester: next,
                version: {
                  ...row.version,
                  id: 'v2',
                  versionNumber: '2.0',
                  status: 'ACTIVE',
                },
              },
            ],
          })}
          assignmentId={row.id}
          versions={[]}
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      ),
      reads: { '/api/cohorts': [COHORT], '/api/semesters': [SEMESTER, next] },
      writeResponse: () => json(cohortSchedule()),
    });
    await selectReleaseOption('Từ học kỳ', 'NEXT · 2027-06-01');
    const replace = await screen.findByRole('checkbox', {
      name: /Thay thế các dòng/,
    });
    const submit = screen.getByRole('button', { name: 'Tiếp tục xác nhận' });
    expect(submit).toBeDisabled();
    fireEvent.click(replace);
    fireEvent.click(submit);
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Xác nhận sửa học kỳ áp dụng',
      }),
    );
    await waitFor(() =>
      expect(writes[0]).toEqual({
        method: 'PATCH',
        url: '/api/programs/p1/cohort-versions/a1',
        body: {
          expectedRevision: 'a'.repeat(64),
          fromSemesterId: 'next',
          replaceSameSemester: true,
        },
      }),
    );
  });
  it('closes a confirmation if a background revision changes without submitting', async () => {
    const { writes } = renderForm();
    await createConfirmation();
    fireEvent.click(screen.getByRole('button', { name: 'Đổi revision nền' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Xác nhận gán phiên bản' }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByText(/Lịch gán hoặc lịch học kỳ đã thay đổi/),
    ).toBeInTheDocument();
    expect(writes).toEqual([]);
  });
  it('keeps choices after stale 409, never retries and requires reload plus reconfirmation', async () => {
    const { writes, saved } = renderForm({ stale: true });
    const dialog = await createConfirmation();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Xác nhận gán phiên bản' }),
    );
    expect(
      await screen.findByRole('button', { name: 'Nạp lại dữ liệu' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Tiếp tục xác nhận' }),
    ).toBeDisabled();
    expect(
      screen.getByLabelText('Phiên bản ban hành').closest('.ant-select'),
    ).toHaveTextContent(
      '2.0 [Mới nhất] · QĐ-100/2026 · Hiệu lực từ HK 2026-2027-2',
    );
    expect(writes).toHaveLength(1);
    expect(saved).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Nạp lại dữ liệu' }));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Tiếp tục xác nhận' }),
      ).toBeEnabled(),
    );
    expect(writes).toHaveLength(1);
  });
  it('pre-ticks and locks cohorts already assigned to the selected version and submits only newly selected cohorts', async () => {
    const k2 = { id: 'k2', cohortCode: 'K2027', intakeYear: 2027 };
    const { writes } = renderReleasePage({
      path: '/',
      entry: '/',
      element: (
        <CohortVersionAssignmentForm
          assignments={cohortSchedule()}
          versions={[
            versionRef({ id: 'v1', versionNumber: '1.0' }),
            versionRef({ id: 'v2', versionNumber: '2.0' }),
          ]}
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      ),
      reads: {
        '/api/cohorts': [COHORT, k2],
        '/api/semesters': [SEMESTER],
      },
      writeResponse: () => json(cohortSchedule()),
    });

    await selectReleaseOption(
      'Phiên bản ban hành',
      '1.0 [Mới nhất] · QĐ-100/2026 · Hiệu lực từ HK 2026-2027-2',
    );
    const k1Checkbox = await screen.findByRole('checkbox', {
      name: /K2026 \(2026\) · Đã gán/,
    });
    const k2Checkbox = screen.getByRole('checkbox', { name: 'K2027 (2027)' });
    expect(k1Checkbox).toBeChecked();
    expect(k1Checkbox).toBeDisabled();
    expect(k2Checkbox).not.toBeChecked();
    expect(k2Checkbox).toBeEnabled();

    await selectReleaseOption('Từ học kỳ', '2026-2027-2 · 2027-01-18');
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục xác nhận' }));
    expect(
      await screen.findByText(
        'Chọn thêm ít nhất một khóa chưa được gán phiên bản này.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(k2Checkbox);
    expect(k2Checkbox).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục xác nhận' }));
    const confirm = await screen.findByRole('button', {
      name: 'Xác nhận gán phiên bản',
    });
    fireEvent.click(confirm);
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]?.body).toEqual({
      cohortIds: ['k2'],
      programVersionId: 'v1',
      fromSemesterId: 's1',
      expectedRevision: 'a'.repeat(64),
    });
  });

  it('disables edit confirmation when semester is unchanged and explains gap risk when moving later', async () => {
    const { writes, saved } = renderForm({ edit: true });
    const submit = await screen.findByRole('button', {
      name: 'Tiếp tục xác nhận',
    });
    expect(submit).toBeDisabled();
    expect(
      screen.getByText(/Đang giữ nguyên học kỳ hiện tại \(2026-2027-2\)/),
    ).toBeInTheDocument();

    await selectReleaseOption('Từ học kỳ', 'NEXT · 2027-06-01');
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);
    const title = await screen.findByText('Xác nhận sửa học kỳ áp dụng', {
      selector: '.ant-modal-title',
    });
    const dialog = title.closest<HTMLElement>('[role=dialog]')!;
    expect(within(dialog).getByText(/Tạo khoảng trống áp dụng/)).toBeVisible();
    expect(within(dialog).getByText(/Chưa gán phiên bản/)).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Quay lại' }));
    expect(writes).toEqual([]);
    expect(saved).not.toHaveBeenCalled();
  });

  it('excludes Draft and disables semesters without a start date', async () => {
    renderForm();
    fireEvent.mouseDown(screen.getByLabelText('Phiên bản ban hành'));
    await screen.findByText(
      '2.0 [Mới nhất] · QĐ-100/2026 · Hiệu lực từ HK 2026-2027-2',
      {
        selector: '.ant-select-item-option-content',
      },
    );
    expect(
      screen.queryByText('Nháp', {
        selector: '.ant-select-item-option-content',
      }),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByLabelText('Phiên bản ban hành'), {
      key: 'Escape',
    });
    fireEvent.mouseDown(screen.getByLabelText('Từ học kỳ'));
    const option = await screen.findByText('UNKNOWN · Chưa có ngày bắt đầu', {
      selector: '.ant-select-item-option-content',
    });
    expect(option.closest('.ant-select-item-option')).toHaveClass(
      'ant-select-item-option-disabled',
    );
  });
});
