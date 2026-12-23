import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { COHORT, SEMESTER, json, renderReleasePage } from '../testRender';
import { BulkAssignCohortProgramsModal } from './BulkAssignCohortProgramsModal';

afterEach(() => vi.unstubAllGlobals());

it('explains missing selections inside the dialog without submitting', async () => {
  const { writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: { '/api/cohorts': [], '/api/semesters': [] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Áp dụng (0 CTĐT)' }));
  const warning = await screen.findByText(
    /Chọn khóa tuyển sinh\. Chọn học kỳ áp dụng/,
  );
  expect(screen.getByRole('dialog')).toContainElement(warning);
  expect(warning).toHaveTextContent('Chọn ít nhất 1 chương trình đào tạo');
  expect(writes).toHaveLength(0);
});

it('excludes manually selected versions that become ineligible in an earlier semester', async () => {
  const earlierSemester = {
    ...SEMESTER,
    id: 's0',
    semesterCode: '2026-2027-1',
    startDate: '2026-08-01',
  };
  const { writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [COHORT],
      '/api/semesters': [SEMESTER, earlierSemester],
      '/api/cohorts/k1/active-programs': [
        {
          programCode: 'P1',
          programName: 'CTĐT 1',
          facultyName: 'CNTT',
          activeVersionId: 'v1',
          alreadyAssigned: false,
          effectiveSemesterStartDate: '2026-01-01',
        },
        {
          programCode: 'P2',
          programName: 'CTĐT 2',
          facultyName: 'CNTT',
          activeVersionId: 'v2',
          alreadyAssigned: false,
          effectiveSemesterStartDate: '2027-01-01',
        },
      ],
    },
    writeResponse: () => json({ assigned: 1, skipped: 0 }),
  });
  await screen.findByText('P1');
  fireEvent.click(screen.getByRole('button', { name: 'Chọn tất cả chưa gán' }));
  expect(
    screen.getByRole('button', { name: 'Áp dụng (2 CTĐT)' }),
  ).toBeEnabled();
  fireEvent.mouseDown(screen.getAllByRole('combobox')[1]);
  fireEvent.click(
    await screen.findByText('2026-2027-1 · 2026-2027 (bắt đầu 2026-08-01)', {
      selector: '.ant-select-item-option-content',
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }));
  await waitFor(() =>
    expect(writes).toEqual([
      {
        method: 'POST',
        url: '/api/cohorts/k1/bulk-assign',
        body: { fromSemesterId: 's0', versionIds: ['v1'] },
      },
    ]),
  );
});

it('copies all eligible programs from the reference year when the semester changes', async () => {
  const { writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [COHORT],
      '/api/semesters': [
        {
          ...SEMESTER,
          id: 's0',
          semesterCode: '2610',
          termInYear: 1,
          startDate: '2026-08-01',
        },
        SEMESTER,
      ],
      '/api/cohorts/k1/active-programs': ['P1', 'P2', 'P3', 'P4'].map(
        (code, index) => ({
          programCode: code,
          programName: `CTĐT ${code}`,
          facultyName: 'CNTT',
          activeVersionId: `latest-${code}`,
          alreadyAssigned: index === 3,
          appliedIntakeYears: [index === 2 ? 2024 : 2025],
          effectiveSemesterStartDate: index === 1 ? '2027-01-01' : '2026-01-01',
        }),
      ),
    },
    writeResponse: () => json({ assigned: 2, skipped: 0 }),
  });
  await screen.findByText('P1');
  fireEvent.mouseDown(screen.getAllByRole('combobox')[2]);
  fireEvent.click(
    await screen.findByText('Áp dụng năm 2025 (K2025)', {
      selector: '.ant-select-item-option-content',
    }),
  );
  expect(
    screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }),
  ).toBeEnabled();
  fireEvent.mouseDown(screen.getAllByRole('combobox')[1]);
  fireEvent.click(
    await screen.findByText('2026-2027-2 · 2026-2027 (bắt đầu 2027-01-18)', {
      selector: '.ant-select-item-option-content',
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Áp dụng (2 CTĐT)' }));
  await waitFor(() =>
    expect(writes).toEqual([
      {
        method: 'POST',
        url: '/api/cohorts/k1/bulk-assign',
        body: { fromSemesterId: 's1', versionIds: ['latest-P1', 'latest-P2'] },
      },
    ]),
  );
});

it('distinguishes a failed program preview from an empty year and allows retry', async () => {
  const { reads, writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [COHORT],
      '/api/semesters': [SEMESTER],
      '/api/cohorts/k1/active-programs': json({ message: 'Tạm gián đoạn' }, 503),
    },
  });
  const retry = await screen.findByRole('button', {
    name: 'Tải lại danh sách CTĐT',
  });
  expect(screen.queryByText('Không có CTĐT hiện hành nào phù hợp.')).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Áp dụng (0 CTĐT)' }),
  ).toBeDisabled();
  fireEvent.click(retry);
  await waitFor(() =>
    expect(
      reads.filter((url) => url.endsWith('/active-programs')),
    ).toHaveLength(2),
  );
  expect(writes).toEqual([]);
});

it('shows hidden selections and preserves them when toggling a visible row', async () => {
  renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [COHORT],
      '/api/semesters': [SEMESTER],
      '/api/cohorts/k1/active-programs': ['P1', 'P2'].map((programCode) => ({
        programCode,
        programName: `CTĐT ${programCode}`,
        facultyName: 'CNTT',
        activeVersionId: programCode,
        alreadyAssigned: false,
      })),
    },
  });
  await screen.findByText('P1');
  fireEvent.change(
    screen.getByPlaceholderText('Tìm theo mã CTĐT, tên hoặc khoa...'),
    { target: { value: 'P1' } },
  );
  expect(screen.getByText(/1 đang ẩn bởi bộ lọc/)).toHaveTextContent(
    'Đã chọn 2 CTĐT (1 đang ẩn bởi bộ lọc)',
  );
  fireEvent.click(screen.getAllByRole('checkbox')[1]);
  expect(screen.getByText(/1 đang ẩn bởi bộ lọc/)).toHaveTextContent(
    'Đã chọn 1 CTĐT (1 đang ẩn bởi bộ lọc)',
  );
  expect(
    screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }),
  ).toBeEnabled();
});

it('keeps default selection within the reference year after changing cohorts (UAT2-10)', async () => {
  const items = [2025, 2024].map((year) => ({
    programId: `p${year}`,
    programCode: `P${year}`,
    programName: `CTĐT ${year}`,
    facultyName: 'CNTT',
    activeVersionId: `v${year}`,
    versionNumber: '1.0',
    effectiveSemesterStartDate: '2026-01-01',
    alreadyAssigned: false,
    appliedIntakeYears: [year],
  }));
  const { writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [
        COHORT,
        { id: 'k2', cohortCode: 'K2027', intakeYear: 2027 },
      ],
      '/api/semesters': [SEMESTER],
      '/api/cohorts/k1/active-programs': items,
      '/api/cohorts/k2/active-programs': items.map((item) => ({
        ...item,
        activeVersionId: `${item.activeVersionId}-k2`,
      })),
    },
    writeResponse: () => json({ assigned: 1, skipped: 0 }),
  });
  await screen.findByText('P2025');
  fireEvent.mouseDown(screen.getAllByRole('combobox')[2]);
  fireEvent.click(
    await screen.findByText('Áp dụng năm 2025 (K2025)', {
      selector: '.ant-select-item-option-content',
    }),
  );
  fireEvent.mouseDown(screen.getAllByRole('combobox')[0]);
  fireEvent.click(
    await screen.findByText('K2027 (năm 2027)', {
      selector: '.ant-select-item-option-content',
    }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }),
    ).toBeEnabled(),
  );
  expect(screen.queryByText('P2024')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }));
  await waitFor(() =>
    expect(writes).toEqual([
      {
        method: 'POST',
        url: '/api/cohorts/k2/bulk-assign',
        body: { fromSemesterId: SEMESTER.id, versionIds: ['v2025-k2'] },
      },
    ]),
  );
});
