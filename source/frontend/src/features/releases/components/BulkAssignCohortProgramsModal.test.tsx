import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  COHORT,
  SEMESTER,
  json,
  renderReleasePage,
  selectReleaseOption,
} from '../testRender';
import { BulkAssignCohortProgramsModal } from './BulkAssignCohortProgramsModal';

afterEach(() => vi.unstubAllGlobals());

const nextCohort = { id: 'k2', cohortCode: 'K2027', intakeYear: 2027 };
const futureCohort = { id: 'k3', cohortCode: 'K2028', intakeYear: 2028 };
const nextSemester = {
  ...SEMESTER,
  id: 's2',
  semesterCode: '2710',
  academicYear: '2027-2028',
  termInYear: 1,
  startDate: '2027-08-02',
  startDateEstimated: true,
};

const sampleProgram = {
  programCode: 'P1',
  programName: 'CTĐT 1',
  facultyName: 'CNTT',
  activeVersionId: 'v1',
  alreadyAssigned: false,
  effectiveSemesterStartDate: '2026-01-01',
};

it('opens the latest cohort with a dated intake term and labels estimated dates', async () => {
  const { reads, writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [futureCohort, COHORT, nextCohort],
      '/api/semesters': [
        SEMESTER,
        nextSemester,
        {
          ...nextSemester,
          id: 's3',
          academicYear: '2028-2029',
          startDate: null,
        },
      ],
      '/api/cohorts/k2/active-programs': [
        sampleProgram,
        {
          ...sampleProgram,
          programCode: 'P2',
          activeVersionId: 'v2',
          effectiveSemesterStartDate: null,
        },
      ],
    },
  });
  expect(screen.getByRole('status')).toHaveTextContent(
    'Đang tải dữ liệu gán CTĐT',
  );
  expect(screen.queryByText('Không có CTĐT hiện hành nào phù hợp.')).toBeNull();
  await waitFor(() =>
    expect(screen.getByText('Thiếu ngày hiệu lực')).toBeVisible(),
  );
  expect(screen.getByText('K2027 (năm 2027)')).toBeVisible();
  expect(screen.getByText(/2710 .*2027-08-02\)/)).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }),
  ).toBeEnabled();
  expect(reads).not.toContain('/api/cohorts/k3/active-programs');
  expect(writes).toEqual([]);
});

it('keeps a locked cohort without borrowing a term and blocks applying an explicitly chosen earlier term', async () => {
  const { writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: (
      <BulkAssignCohortProgramsModal
        open
        initialCohortId="k3"
        lockCohort
        onClose={vi.fn()}
      />
    ),
    reads: {
      '/api/cohorts': [futureCohort, nextCohort],
      '/api/semesters': [nextSemester],
      '/api/cohorts/k3/active-programs': [sampleProgram],
    },
  });
  await waitFor(() =>
    expect(screen.getByText(/Chưa có lịch học cho khóa 2028/)).toBeVisible(),
  );
  expect(screen.getByText('K2028 (năm 2028)')).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Áp dụng (0 CTĐT)' }),
  ).toBeDisabled();
  expect(screen.queryByText(/2710 .*2027-08-02/)).toBeNull();
  await selectReleaseOption(
    'Áp dụng từ học kỳ',
    '2710 · 2027-2028 (bắt đầu 2027-08-02)',
  );
  expect(
    await screen.findByText(/trước năm tuyển sinh của K2028/),
  ).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }),
  ).toBeDisabled();
  expect(writes).toEqual([]);
});

it('reserves disabled assignments for explicit restoration through search, year filters and select all', async () => {
  const { writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [COHORT],
      '/api/semesters': [SEMESTER],
      '/api/cohorts/k1/active-programs': [
        {
          ...sampleProgram,
          assignmentDisabled: true,
          appliedIntakeYears: [2025],
        },
        {
          ...sampleProgram,
          programCode: 'P2',
          activeVersionId: 'v2',
          alreadyAssigned: true,
          assignedVersionNumber: '1.0',
          versionNumber: '2.0',
          assignmentDisabled: true,
          appliedIntakeYears: [2025],
        },
        {
          ...sampleProgram,
          programCode: 'P3',
          activeVersionId: 'v3',
          assignmentDisabled: false,
          appliedIntakeYears: [2025],
        },
      ],
    },
    writeResponse: () => json({ assigned: 1, skipped: 0 }),
  });
  await waitFor(() =>
    expect(screen.getByText(/“Khôi phục”.*lịch sử gán/)).toBeVisible(),
  );
  for (const code of ['P1', 'P2']) {
    const row = within(screen.getByRole('row', { name: new RegExp(code) }));
    expect(row.getByText('Đã vô hiệu hóa')).toBeVisible();
    expect(row.getByRole('checkbox')).toBeDisabled();
    expect(row.getByRole('checkbox')).not.toBeChecked();
  }
  expect(screen.getByText('Đã gán v1.0')).toBeVisible();
  const apply = () => screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' });
  const selectAll = () =>
    screen.getByRole('button', { name: 'Chọn tất cả chưa gán' });
  expect(apply()).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn tất cả' }));
  const headerCheckbox = () => screen.getAllByRole('checkbox')[0];
  fireEvent.click(headerCheckbox());
  expect(apply()).toBeEnabled();
  expect(
    within(screen.getByRole('row', { name: /P3/ })).getByRole('checkbox'),
  ).toBeChecked();
  fireEvent.click(headerCheckbox());
  const search = screen.getByPlaceholderText(
    'Tìm theo mã CTĐT, tên hoặc khoa...',
  );
  fireEvent.change(search, { target: { value: 'P1' } });
  expect(selectAll()).toBeDisabled();
  expect(headerCheckbox()).toBeDisabled();
  expect(
    screen.getByRole('button', { name: 'Áp dụng (0 CTĐT)' }),
  ).toBeDisabled();
  fireEvent.change(search, { target: { value: '' } });
  await selectReleaseOption(
    'Lọc theo năm áp dụng trước',
    'Áp dụng năm 2025 (K2025)',
  );
  expect(apply()).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn tất cả' }));
  fireEvent.click(selectAll());
  fireEvent.click(apply());
  expect(writes).toEqual([]);
  fireEvent.click(
    await screen.findByRole('button', { name: 'Xác nhận áp dụng' }),
  );
  await waitFor(() =>
    expect(writes).toEqual([
      {
        method: 'POST',
        url: '/api/cohorts/k1/bulk-assign',
        body: { fromSemesterId: 's1', versionIds: ['v3'] },
      },
    ]),
  );
});

it('drops a manual selection if a refreshed preview reports the assignment as disabled', async () => {
  const items = [{ ...sampleProgram, assignmentDisabled: false }];
  const { client, writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [COHORT],
      '/api/semesters': [SEMESTER],
      '/api/cohorts/k1/active-programs': items,
    },
  });
  await screen.findByText('P1');
  fireEvent.click(screen.getByRole('button', { name: 'Chọn tất cả chưa gán' }));
  expect(
    screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }),
  ).toBeEnabled();
  items[0].assignmentDisabled = true;
  await client.refetchQueries({ type: 'active' });
  await screen.findByText('Đã vô hiệu hóa');
  expect(
    screen.getByRole('button', { name: 'Áp dụng (0 CTĐT)' }),
  ).toBeDisabled();
  expect(
    screen.getByRole('button', { name: 'Chọn tất cả chưa gán' }),
  ).toBeDisabled();
  expect(writes).toEqual([]);
});

it('requires a narrower selection when the list exceeds the 300-version API limit', async () => {
  const { writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [COHORT],
      '/api/semesters': [SEMESTER],
      '/api/cohorts/k1/active-programs': Array.from(
        { length: 301 },
        (_, i) => ({
          ...sampleProgram,
          programCode: `P${i}`,
          activeVersionId: `v${i}`,
          appliedIntakeYears: [i === 300 ? 2025 : 2024],
        }),
      ),
    },
  });
  await waitFor(() =>
    expect(screen.getByText(/Tối đa 300 CTĐT/)).toBeVisible(),
  );
  expect(
    screen.getByRole('button', { name: 'Chọn tất cả chưa gán' }),
  ).toBeDisabled();
  expect(
    screen.getByRole('button', { name: 'Áp dụng (0 CTĐT)' }),
  ).toBeDisabled();
  await selectReleaseOption(
    'Lọc theo năm áp dụng trước',
    'Áp dụng năm 2024 (K2024)',
  );
  expect(
    screen.getByRole('button', { name: 'Áp dụng (300 CTĐT)' }),
  ).toBeEnabled();
  await selectReleaseOption(
    'Lọc theo năm áp dụng trước',
    'Áp dụng năm 2025 (K2025)',
  );
  expect(
    screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }),
  ).toBeEnabled();
  expect(writes).toEqual([]);
});

it('explains missing selections inside the dialog without submitting', async () => {
  const { writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: { '/api/cohorts': [], '/api/semesters': [] },
  });
  await screen.findByText(/Chưa có khóa tuyển sinh khớp/);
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
    termInYear: 1,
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
  await selectReleaseOption(
    'Áp dụng từ học kỳ',
    '2026-2027-2 · 2026-2027 (bắt đầu 2027-01-18)',
  );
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
  expect(writes).toEqual([]);
  fireEvent.click(
    await screen.findByRole('button', { name: 'Xác nhận áp dụng' }),
  );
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
  expect(writes).toEqual([]);
  fireEvent.click(
    await screen.findByRole('button', { name: 'Xác nhận áp dụng' }),
  );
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
      '/api/cohorts/k1/active-programs': json(
        { message: 'Tạm gián đoạn' },
        503,
      ),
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
        effectiveSemesterStartDate: '2026-01-01',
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
  fireEvent.click(screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }));
  await waitFor(() =>
    expect(screen.getByText(/1 CTĐT đã chọn đang bị ẩn/)).toBeVisible(),
  );
  expect(screen.getByText('P2')).toBeVisible();
  expect(screen.getByText('Vô hiệu hóa')).toBeVisible();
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
    element: (
      <BulkAssignCohortProgramsModal
        open
        initialCohortId="k1"
        onClose={vi.fn()}
      />
    ),
    reads: {
      '/api/cohorts': [COHORT, nextCohort],
      '/api/semesters': [SEMESTER, nextSemester],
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
  expect(writes).toEqual([]);
  fireEvent.click(
    await screen.findByRole('button', { name: 'Xác nhận áp dụng' }),
  );
  await waitFor(() =>
    expect(writes).toEqual([
      {
        method: 'POST',
        url: '/api/cohorts/k2/bulk-assign',
        body: { fromSemesterId: nextSemester.id, versionIds: ['v2025-k2'] },
      },
    ]),
  );
});

it('warns instead of reporting a successful assignment when every CTĐT is skipped', async () => {
  const onClose = vi.fn();
  renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={onClose} />,
    reads: {
      '/api/cohorts': [COHORT],
      '/api/semesters': [SEMESTER],
      '/api/cohorts/k1/active-programs': [sampleProgram],
    },
    writeResponse: () => json({ assigned: 0, skipped: 1 }),
  });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Áp dụng (1 CTĐT)' }),
  );
  fireEvent.click(
    await screen.findByRole('button', { name: 'Xác nhận áp dụng' }),
  );
  expect(await screen.findByText(/Không áp dụng thêm CTĐT nào/)).toBeVisible();
  expect(onClose).not.toHaveBeenCalled();
});

it('filters programs by faculty and supports 2-step confirmation inside the same modal', async () => {
  const { writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [COHORT],
      '/api/semesters': [SEMESTER],
      '/api/cohorts/k1/active-programs': [
        { ...sampleProgram, programCode: 'P1', facultyName: 'Khoa CNTT', activeVersionId: 'v1' },
        { ...sampleProgram, programCode: 'P2', facultyName: 'Khoa Điện', activeVersionId: 'v2' },
      ],
    },
    writeResponse: () => json({ assigned: 1, skipped: 0 }),
  });
  await screen.findByText('P1');
  await selectReleaseOption('Lọc theo khoa', 'Khoa Điện');
  expect(screen.queryByText('P1')).not.toBeInTheDocument();
  expect(screen.getByText('P2')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Chọn tất cả chưa gán' }));
  fireEvent.click(screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }));
  expect(await screen.findByRole('button', { name: 'Quay lại' })).toBeVisible();
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận áp dụng' }));
  await waitFor(() =>
    expect(writes).toEqual([
      {
        method: 'POST',
        url: '/api/cohorts/k1/bulk-assign',
        body: { fromSemesterId: 's1', versionIds: ['v2'] },
      },
    ]),
  );
});

it('limits default selection to the filtered faculty so programs from other faculties are never silently submitted (P0-2)', async () => {
  const { writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [COHORT],
      '/api/semesters': [SEMESTER],
      '/api/cohorts/k1/active-programs': [
        {
          ...sampleProgram,
          programId: 'prog-a',
          programCode: 'P-CNTT',
          facultyName: 'Khoa CNTT',
          activeVersionId: 'v-cntt',
          versionNumber: '1.0',
        },
        {
          ...sampleProgram,
          programId: 'prog-b',
          programCode: 'P-DIEN',
          facultyName: 'Khoa Điện',
          activeVersionId: 'v-dien',
          versionNumber: '1.0',
        },
      ],
    },
    writeResponse: () => json({ assigned: 1, skipped: 0 }),
  });

  await screen.findByText('P-CNTT');
  expect(
    screen.getByRole('button', { name: 'Áp dụng (2 CTĐT)' }),
  ).toBeEnabled();

  await selectReleaseOption('Lọc theo khoa', 'Khoa CNTT');
  // Without clicking "Chọn tất cả", default selection must narrow strictly to Khoa CNTT.
  expect(
    screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }),
  ).toBeEnabled();
  expect(screen.queryByText('P-DIEN')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }));
  fireEvent.click(
    await screen.findByRole('button', { name: 'Xác nhận áp dụng' }),
  );
  await waitFor(() =>
    expect(writes).toEqual([
      {
        method: 'POST',
        url: '/api/cohorts/k1/bulk-assign',
        body: { fromSemesterId: 's1', versionIds: ['v-cntt'] },
      },
    ]),
  );
});

it('freezes confirmed versionIds snapshot and blocks confirmation when eligible programs change on refetch (P0-2)', async () => {
  const activePrograms = [
    {
      ...sampleProgram,
      programId: 'prog-a',
      programCode: 'P-A',
      facultyName: 'Khoa CNTT',
      activeVersionId: 'v-a',
      versionNumber: '1.0',
    },
  ];
  const { client, writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [COHORT],
      '/api/semesters': [SEMESTER],
      '/api/cohorts/k1/active-programs': activePrograms,
    },
    writeResponse: () => json({ assigned: 1, skipped: 0 }),
  });

  await screen.findByText('P-A');
  fireEvent.click(screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }));
  const confirmButton = await screen.findByRole('button', {
    name: 'Xác nhận áp dụng',
  });
  expect(confirmButton).toBeEnabled();

  // Simulate background refetch adding a brand new eligible program C while on confirm step.
  activePrograms.push({
    ...sampleProgram,
    programId: 'prog-c',
    programCode: 'P-C',
    facultyName: 'Khoa CNTT',
    activeVersionId: 'v-c',
    versionNumber: '1.0',
  });
  await client.refetchQueries({ type: 'active' });

  expect(
    await screen.findByText('Danh sách CTĐT hợp lệ vừa thay đổi'),
  ).toBeVisible();
  expect(confirmButton).toBeDisabled();
  // Snapshot table must still show only the 1 captured CTĐT, never silently appending P-C.
  expect(screen.queryByText('P-C')).not.toBeInTheDocument();
  expect(writes).toEqual([]);
});

it('auto-selects the latest eligible PENDING version for the chosen term and allows switching to ACTIVE without assigning both', async () => {
  const spring2720 = {
    ...nextSemester,
    id: 's2720',
    semesterCode: '2720',
    termInYear: 2,
    startDate: '2028-01-10',
    startDateEstimated: false,
  };
  const { writes } = renderReleasePage({
    path: '/',
    entry: '/',
    element: <BulkAssignCohortProgramsModal open onClose={vi.fn()} />,
    reads: {
      '/api/cohorts': [nextCohort],
      '/api/semesters': [nextSemester, spring2720],
      '/api/cohorts/k2/active-programs': [
        {
          ...sampleProgram,
          programId: 'p-cntt',
          programCode: 'CNTT-KS-DT',
          programName: 'CNTT Kỹ sư Đặc thù',
          activeVersionId: 'v6',
          versionNumber: '6.0',
          versionStatus: 'PENDING',
          effectiveSemesterStartDate: '2028-01-10',
          candidateVersions: [
            {
              versionId: 'v6',
              versionNumber: '6.0',
              status: 'PENDING',
              decisionNumber: '1806/QD',
              effectiveSemesterCode: '2720',
              effectiveSemesterStartDate: '2028-01-10',
              assignmentDisabled: false,
            },
            {
              versionId: 'v5',
              versionNumber: '5.0',
              status: 'ACTIVE',
              decisionNumber: '100/QD',
              effectiveSemesterCode: '2710',
              effectiveSemesterStartDate: '2027-08-02',
              assignmentDisabled: false,
            },
          ],
        },
      ],
    },
    writeResponse: () => json({ assigned: 1, skipped: 0 }),
  });

  // At default 2710 (2027-08-02), v6.0 (2028-01-10) is not effective yet → falls back to v5.0.
  await screen.findByText('CNTT-KS-DT');
  expect(screen.getByText('v5.0')).toBeInTheDocument();

  // Switch term to 2720 (2028-01-10) → auto-selects latest eligible v6.0 (Chờ hiệu lực).
  await selectReleaseOption(
    'Áp dụng từ học kỳ',
    '2720 · 2027-2028 (bắt đầu 2028-01-10)',
  );
  expect(await screen.findByText(/v6\.0 · Chờ hiệu lực/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Áp dụng (1 CTĐT)' }));
  fireEvent.click(
    await screen.findByRole('button', { name: 'Xác nhận áp dụng' }),
  );
  await waitFor(() =>
    expect(writes).toEqual([
      {
        method: 'POST',
        url: '/api/cohorts/k2/bulk-assign',
        body: { fromSemesterId: 's2720', versionIds: ['v6'] },
      },
    ]),
  );
});
