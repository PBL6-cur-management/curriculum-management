import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RELEASE_QUERY_KEYS } from '../hooks/useReleases';
import {
  COHORT,
  SEMESTER,
  cohortSchedule,
  json,
  renderReleasePage,
  versionRef,
} from '../testRender';
import { CohortVersionAssignmentsPage } from './CohortVersionAssignmentsPage';

afterEach(() => vi.unstubAllGlobals());

const schedulePath = '/api/programs/p1/cohort-versions';
const disabledSchedule = cohortSchedule({
  revision: 'b'.repeat(64),
  assignments: [
    { ...cohortSchedule().assignments[0], disabledAt: '2026-11-03T05:00:00Z' },
  ],
});

function renderStatusPage(
  schedule = cohortSchedule(),
  writeResponse?: Parameters<typeof renderReleasePage>[0]['writeResponse'],
) {
  const responses: Record<string, unknown> = {
    [schedulePath]: schedule,
    '/api/programs/p1/versions': { versions: [versionRef()] },
    '/api/cohorts': [COHORT],
    '/api/semesters': [SEMESTER],
  };
  return {
    ...renderReleasePage({
      path: '/programs/:programId/cohort-versions',
      entry: '/programs/p1/cohort-versions?cohortId=k1',
      element: <CohortVersionAssignmentsPage />,
      reads: responses,
      writeResponse,
    }),
    responses,
  };
}

async function openStatusDialog(action: 'Vô hiệu hóa' | 'Khôi phục') {
  fireEvent.click(await screen.findByRole('button', { name: action }));
  const dialog = within(await screen.findByRole('dialog'));
  const confirm = dialog.getByRole('button', {
    name: `Xác nhận ${action.toLowerCase()}`,
  });
  return { dialog, confirm };
}

describe('CohortVersionAssignmentsPage status changes', () => {
  it.each([true, false])(
    'restores a superseded row with useLatestCorrection=%s',
    async (useLatestCorrection) => {
      const schedule = {
        ...disabledSchedule,
        assignments: [
          {
            ...disabledSchedule.assignments[0],
            supersededByVersion: { id: 'v2', versionNumber: '1.1' },
          },
        ],
      };
      const { writes } = renderStatusPage(schedule, () =>
        json(cohortSchedule()),
      );
      const { dialog, confirm } = await openStatusDialog('Khôi phục');
      const option = dialog.getByRole('checkbox', { name: /Tự động chuyển/ });
      expect(option).toBeChecked();
      if (!useLatestCorrection) fireEvent.click(option);
      expect(
        dialog.getByText(
          useLatestCorrection
            ? /Khóa sẽ dùng bản đính chính mới nhất v1.1/
            : /Khôi phục bản cũ v1.0/,
        ),
      ).toBeInTheDocument();
      fireEvent.click(confirm);
      await waitFor(() =>
        expect(writes[0].body).toEqual({
          disabled: false,
          expectedRevision: schedule.revision,
          useLatestCorrection,
        }),
      );
    },
  );
  it('renders schedule without the lookup panel or info banner, hides Lịch sử/Mới nhất tags, and marks superseded cohort milestones clearly', async () => {
    const base = cohortSchedule().assignments[0];
    renderStatusPage(
      cohortSchedule({
        assignments: [
          {
            ...base,
            id: 'a2',
            version: {
              ...base.version,
              id: 'v2',
              versionNumber: '2.0',
              status: 'HISTORICAL',
              decisionNumber: '424/QĐ-ĐHBK',
            },
            fromSemester: {
              ...SEMESTER,
              id: 's2320',
              semesterCode: '2320',
              startDate: '2024-01-15',
            },
          },
          {
            ...base,
            id: 'a1',
            version: {
              ...base.version,
              id: 'v3',
              versionNumber: '3.0',
              status: 'ACTIVE',
              decisionNumber: '651/QĐ-ĐHBK',
            },
            fromSemester: {
              ...SEMESTER,
              id: 's2310',
              semesterCode: '2310',
              startDate: '2023-07-31',
            },
          },
        ],
      }),
    );
    expect(await screen.findByText('424/QĐ-ĐHBK')).toBeInTheDocument();
    expect(
      screen.queryByText('Tra cứu phiên bản theo học kỳ'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Phiên bản mới không tự áp dụng cho mọi khóa/),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Lịch sử')).not.toBeInTheDocument();
    expect(screen.queryByText('Mới nhất')).not.toBeInTheDocument();
    expect(
      screen.getByRole('row', {
        name: /K2023|K2026.*424\/QĐ-ĐHBK.*Đang áp dụng/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('row', { name: /651\/QĐ-ĐHBK.*Trước HK 2320/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Đến trước HK 2320 (chuyển sang v2.0)'),
    ).toBeInTheDocument();
    expect(screen.getByText('Áp dụng từ HK 2320 trở đi')).toBeInTheDocument();
  });

  it('leaves the active row intact when the status write is forbidden', async () => {
    const { writes } = renderStatusPage(cohortSchedule(), () =>
      json(
        { code: 'FORBIDDEN', message: 'Bạn không có quyền thay đổi lịch gán.' },
        403,
      ),
    );
    const { dialog, confirm } = await openStatusDialog('Vô hiệu hóa');
    fireEvent.click(confirm);
    expect(
      await dialog.findByText('Bạn không có quyền thay đổi lịch gán.'),
    ).toBeInTheDocument();
    expect(confirm).toBeDisabled();
    expect(
      screen.getByRole('row', { name: /K2026.*Đang áp dụng/ }),
    ).toBeInTheDocument();
    expect(writes).toHaveLength(1);
  });

  it('keeps the row, confirms both directions and uses the new revision when restoring', async () => {
    const respond = vi
      .fn()
      .mockReturnValueOnce(json(disabledSchedule))
      .mockReturnValueOnce(json(cohortSchedule({ revision: 'c'.repeat(64) })));
    const { writes } = renderStatusPage(cohortSchedule(), respond);
    const initial = await openStatusDialog('Vô hiệu hóa');
    expect(initial.dialog.getByText('K2026')).toBeInTheDocument();
    expect(
      initial.dialog.getByText(/2026-2027-2 · 2027-01-18/),
    ).toBeInTheDocument();
    expect(
      initial.dialog.getByText(/lịch sử thay đổi gán khóa được giữ nguyên/),
    ).toBeInTheDocument();
    await waitFor(() => expect(initial.dialog.getByText('v1.0')).toBeVisible());
    expect(initial.dialog.getByText('Đã vô hiệu hóa')).toBeVisible();
    expect(initial.dialog.getByText(/bỏ qua dòng này/)).toBeInTheDocument();
    fireEvent.click(initial.dialog.getByRole('button', { name: 'Hủy' }));
    expect(writes).toEqual([]);
    const disable = await openStatusDialog('Vô hiệu hóa');
    fireEvent.click(disable.confirm);
    const row = await screen.findByRole('row', {
      name: /K2026.*Đã vô hiệu hóa/,
    });
    expect(within(row).getByRole('link', { name: '1.0' })).toHaveAttribute(
      'href',
      '/programs/p1/versions/v1',
    );
    expect(
      within(row).queryByRole('button', { name: 'Sửa học kỳ áp dụng' }),
    ).toBeNull();
    expect(within(row).queryByRole('button', { name: /Xóa/ })).toBeNull();
    expect(
      within(row).getByRole('button', { name: 'Khôi phục' }),
    ).toBeEnabled();
    const restore = await openStatusDialog('Khôi phục');
    expect(
      restore.dialog.getByText(/được xét lại từ học kỳ/),
    ).toBeInTheDocument();
    fireEvent.click(restore.confirm);
    expect(
      await screen.findByRole('button', { name: 'Sửa học kỳ áp dụng' }),
    ).toBeEnabled();
    expect(
      screen.getByRole('row', { name: /K2026.*Đang áp dụng/ }),
    ).toBeInTheDocument();
    expect(writes).toEqual([
      {
        method: 'PATCH',
        url: `${schedulePath}/a1/status`,
        body: { disabled: true, expectedRevision: 'a'.repeat(64) },
      },
      {
        method: 'PATCH',
        url: `${schedulePath}/a1/status`,
        body: { disabled: false, expectedRevision: 'b'.repeat(64) },
      },
    ]);
  });

  it('locks controls during a pending write, ignores repeated clicks and waits for the server', async () => {
    let resolve!: (response: Response) => void;
    const response = new Promise<Response>((done) => {
      resolve = done;
    });
    const { writes } = renderStatusPage(cohortSchedule(), () => response);
    const { dialog, confirm } = await openStatusDialog('Vô hiệu hóa');
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(confirm).toBeDisabled());
    expect(dialog.getByRole('button', { name: 'Hủy' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Gán phiên bản' }),
    ).toBeDisabled();
    expect(
      screen.queryByRole('row', { name: /K2026.*Đã vô hiệu hóa/ }),
    ).toBeNull();
    expect(writes).toHaveLength(1);
    resolve(json(disabledSchedule));
    expect(
      await screen.findByRole('button', { name: 'Khôi phục' }),
    ).toBeEnabled();
    expect(writes).toHaveLength(1);
  });

  it('keeps a conflicting restore disabled and surfaces the reason without retrying', async () => {
    const { writes } = renderStatusPage(disabledSchedule, () =>
      json(
        {
          code: 'ASSIGNMENT_START_CONFLICT',
          message: 'Đã có phiên bản cùng ngày bắt đầu.',
        },
        409,
      ),
    );
    const { dialog, confirm } = await openStatusDialog('Khôi phục');
    fireEvent.click(confirm);
    expect(
      await dialog.findByText('Đã có phiên bản cùng ngày bắt đầu.'),
    ).toBeInTheDocument();
    expect(confirm).toBeDisabled();
    fireEvent.click(dialog.getByRole('button', { name: 'Hủy' }));
    expect(screen.getByText('Đã vô hiệu hóa')).toBeInTheDocument();
    expect(writes).toHaveLength(1);
  });

  it('reloads after stale 409 and requires a new confirmation for the fresh row', async () => {
    const { responses, writes, reads } = renderStatusPage(
      cohortSchedule(),
      () =>
        json(
          { code: 'ASSIGNMENT_STATE_CHANGED', message: 'Lịch đã đổi.' },
          409,
        ),
    );
    const { dialog, confirm } = await openStatusDialog('Vô hiệu hóa');
    responses[schedulePath] = disabledSchedule;
    fireEvent.click(confirm);
    expect(
      await dialog.findByText(/Lịch gán hoặc lịch học kỳ đã thay đổi/),
    ).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Nạp lại dữ liệu' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      await screen.findByRole('button', { name: 'Khôi phục' }),
    ).toBeEnabled();
    expect(reads.filter((url) => url === schedulePath)).toHaveLength(2);
    expect(writes).toHaveLength(1);
  });

  it('does not submit a confirmation opened before a background schedule change', async () => {
    const { client, writes } = renderStatusPage();
    const { dialog } = await openStatusDialog('Vô hiệu hóa');
    act(() => {
      client.setQueryData(
        RELEASE_QUERY_KEYS.cohortVersions('p1'),
        disabledSchedule,
      );
    });
    expect(
      await dialog.findByText(/Lịch gán hoặc lịch học kỳ đã thay đổi/),
    ).toBeInTheDocument();
    expect(
      dialog.queryByRole('button', { name: 'Xác nhận vô hiệu hóa' }),
    ).toBeNull();
    expect(writes).toEqual([]);
  });
});

describe('CohortVersionAssignmentsPage', () => {
  it('shows all mappings without calling applied-version lookup on load', async () => {
    const { reads, writes } = renderReleasePage({
      path: '/programs/:programId/cohort-versions',
      entry: '/programs/p1/cohort-versions?cohortId=k1',
      element: <CohortVersionAssignmentsPage />,
      reads: {
        '/api/programs/p1/cohort-versions': cohortSchedule(),
        '/api/programs/p1/versions': { versions: [versionRef()] },
        '/api/cohorts': [COHORT],
        '/api/semesters': [
          SEMESTER,
          { ...SEMESTER, id: 's2', semesterCode: 'OTHER' },
        ],
      },
    });
    expect(await screen.findByText('QD-1')).toBeInTheDocument();
    expect(reads.some((url) => url.includes('applied-version'))).toBe(false);
    expect(writes).toEqual([]);
    expect(screen.queryByText(/đã chuyển.*sinh viên/i)).not.toBeInTheDocument();
  });
  it('paginates program identities, submits search from page one and preserves cohort context', async () => {
    const item = {
      id: 'p1',
      programCode: '1024034',
      programName: 'Kỹ thuật máy tính',
    };
    const result = { items: [item], total: 41, page: 1, pageSize: 20 };
    const { reads } = renderReleasePage({
      path: '/cohort-versions',
      entry: '/cohort-versions?cohortId=k1',
      element: <CohortVersionAssignmentsPage />,
      reads: {
        '/api/programs?page=1&pageSize=20&status=ACTIVE': result,
        '/api/programs?page=2&pageSize=20&status=ACTIVE': {
          ...result,
          page: 2,
        },
        '/api/programs?page=1&pageSize=20&q=1024034&status=ACTIVE': result,
      },
    });
    expect(
      await screen.findByRole('link', { name: 'Gán phiên bản cho khóa' }),
    ).toHaveAttribute('href', '/programs/p1/cohort-versions?cohortId=k1');
    fireEvent.click(screen.getByTitle('Next Page'));
    await waitFor(() =>
      expect(reads).toContain('/api/programs?page=2&pageSize=20&status=ACTIVE'),
    );
    fireEvent.change(screen.getByLabelText('Tìm chương trình'), {
      target: { value: '1024034' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }));
    await waitFor(() =>
      expect(reads).toContain(
        '/api/programs?page=1&pageSize=20&q=1024034&status=ACTIVE',
      ),
    );
  });
  it.each([403, 404])(
    'shows schedule refusal %s rather than an empty schedule',
    async (status) => {
      renderReleasePage({
        path: '/programs/:programId/cohort-versions',
        entry: '/programs/p1/cohort-versions',
        element: <CohortVersionAssignmentsPage />,
        reads: {
          '/api/programs/p1/cohort-versions': json(
            { message: 'Không có quyền' },
            status,
          ),
          '/api/programs/p1/versions': { versions: [] },
          '/api/cohorts': [],
        },
      });
      expect(
        await screen.findByRole('button', { name: 'Thử lại' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Chương trình chưa được gán cho khóa nào.'),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Gán phiên bản' }),
      ).toBeDisabled();
    },
  );
});
