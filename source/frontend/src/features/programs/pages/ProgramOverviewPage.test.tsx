import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App } from 'antd';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { ROUTES } from '../../../routes';
import { ProgramWorkspaceLayout } from '../components/ProgramWorkspaceLayout';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProgramOverviewPage } from './ProgramOverviewPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const FACULTY = { id: 'f1', unitCode: 'KHOA_CNTT', unitName: 'Khoa CNTT' };
const INFO = {
  id: 'v1',
  versionNumber: null,
  status: 'DRAFT',
  programName: 'Kỹ thuật máy tính',
  majorCode: '7480106',
  majorName: 'Kỹ thuật máy tính',
  semesterCount: 10,
  totalCredits: '150',
  compulsoryCredits: '140',
  electiveCredits: '10',
  updatedAt: '2026-10-19T00:00:00.000Z',
};
const PROGRAM = {
  id: 'p1',
  programCode: '1024034',
  degreeLevel: 'ENGINEER',
  status: 'ACTIVE',
  faculty: FACULTY,
  programName: 'Kỹ thuật máy tính',
  currentVersion: { id: 'v1', versionNumber: null, status: 'DRAFT' },
  directors: [],
  currentVersionInfo: INFO,
  draftVersion: INFO,
  versions: [{ id: 'v1', versionNumber: null, status: 'DRAFT' }],
  clonedFrom: null,
  editPath: 'DIRECT',
  canManage: true,
  canClone: true,
  createdAt: '2026-10-19T00:00:00.000Z',
  updatedAt: '2026-10-19T00:00:00.000Z',
};
const director = (patch: Record<string, unknown> = {}) => ({
  id: 'd1',
  director: { id: 'u1', fullName: 'Nguyễn An' },
  validFrom: '2026-01-01',
  validTo: null,
  state: 'ACTIVE',
  assignedBy: { id: 'a', fullName: 'Quản trị' },
  revokedAt: null,
  revokedBy: null,
  ...patch,
});

const ME = {
  id: 'u1',
  username: 'u',
  userCode: 'U',
  fullName: 'U',
  email: null,
  mustChangePassword: false,
  orgUnit: null,
  roles: [{ roleCode: 'R3' }],
  permissions: ['outcome.view', 'program.view'],
};

const WORKSPACE_VIEWS = [
  ROUTES.curriculum,
  ROUTES.electiveGroups,
  ROUTES.consistency,
  ROUTES.plos,
  ROUTES.coursePloMatrix,
  ROUTES.cloPloMatrix,
  ROUTES.outcomeCoverage,
  ROUTES.courseGraph,
  ROUTES.programHealth,
  ROUTES.versionHistory,
  ROUTES.versionCompare,
  ROUTES.versionTimeline,
  ROUTES.cohortVersionAssignments,
];

function Here() {
  const { pathname } = useLocation();
  return (
    <>
      <output aria-label="Đang ở">{pathname}</output>
      {pathname.endsWith('/course-graph') && (
        <input aria-label="Học phần đang chọn" />
      )}
    </>
  );
}

const openTab = async (name: string) =>
  fireEvent.click(await screen.findByRole('tab', { name }, { timeout: 3000 }));
const here = async () =>
  (await screen.findByRole('status', { name: 'Đang ở' })).textContent;

function renderPage(
  program: Record<string, unknown> = PROGRAM,
  directors: unknown[] = [],
  me: Record<string, unknown> | null = null,
  initialEntry = '/programs/p1',
  versionInfo: Record<string, unknown> | null = null,
  tracks: unknown[] = [],
) {
  const writes: { url: string; method: string }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === 'POST') {
        writes.push({ url, method: 'POST' });
        return Promise.resolve(json({ ...program, status: 'INACTIVE' }));
      }
      if (url === '/api/auth/me' && me) return Promise.resolve(json(me));
      if (url === '/api/programs/p1/directors')
        return Promise.resolve(json(directors));
      if (url === '/api/programs/p1') return Promise.resolve(json(program));
      if (/^\/api\/program-versions\/[^/]+\/tracks$/.test(url))
        return Promise.resolve(json(tracks));
      if (url.startsWith('/api/program-versions/') && versionInfo)
        return Promise.resolve(json(versionInfo));
      return Promise.resolve(json({}, 404));
    }),
  );
  // The overview inside its real workspace; every other workspace view just prints its URL.
  const router = createMemoryRouter(
    [
      {
        element: <ProgramWorkspaceLayout />,
        children: [
          { path: ROUTES.programDetail, element: <ProgramOverviewPage /> },
          ...WORKSPACE_VIEWS.map((path) => ({ path, element: <Here /> })),
        ],
      },
    ],
    { initialEntries: [initialEntry] },
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <App>
        <RouterProvider router={router} />
      </App>
    </QueryClientProvider>,
  );
  return { writes, router };
}

afterEach(() => vi.unstubAllGlobals());

describe('ProgramOverviewPage', () => {
  it('offers the program-specific cohort assignment view only with its permission', async () => {
    renderPage(PROGRAM, [], {
      ...ME,
      permissions: [...ME.permissions, 'version.assignCohort'],
    });
    await openTab('Phiên bản');
    await openTab('Gán cho từng khóa');
    expect(await here()).toBe('/programs/p1/cohort-versions');
  });
  it('hides cohort assignment without permission', async () => {
    renderPage(PROGRAM, [], ME);
    await openTab('Phiên bản');
    expect(await here()).toBe('/programs/p1/versions');
    expect(
      screen.queryByRole('tab', { name: 'Gán cho từng khóa' }),
    ).not.toBeInTheDocument();
  });
  it('shows the Draft info, the status and the way to the later sections', async () => {
    renderPage();
    expect(
      await screen.findByRole('heading', {
        name: /1024034 — Kỹ thuật máy tính/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Danh sách chương trình' }),
    ).toHaveAttribute('href', '/programs');
    expect(screen.getByText('Tổng tín chỉ')).toBeInTheDocument();
    expect(screen.getByText('150')).toBeInTheDocument();
    for (const name of ['Tổng quan', 'Khung chương trình', 'Phiên bản'])
      expect(screen.getByRole('tab', { name })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tổng quan' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Sửa thông tin' })).toBeEnabled();
    expect(
      screen.getByRole('button', { name: 'Nhân bản' }),
    ).toBeInTheDocument();
  });

  it('displays linked major badge and minGraduationGpa on the overview card', async () => {
    renderPage({
      ...PROGRAM,
      major: {
        id: 'm1',
        majorCode: '7480106',
        majorName: 'Kỹ thuật máy tính',
        degreeGroup: 'CD01',
      },
      draftVersion: { ...INFO, minGraduationGpa: '2.50' },
    });
    expect(
      await screen.findByText('7480106 — Kỹ thuật máy tính'),
    ).toBeInTheDocument();
    expect(screen.getByText('2.50')).toBeInTheDocument();
  });

  it('opens the curriculum views of the Draft version (F-07)', async () => {
    renderPage();
    await openTab('Khung chương trình');
    expect(await here()).toBe('/programs/p1/versions/v1/curriculum');
    await openTab('Nhóm tự chọn');
    expect(await here()).toBe('/programs/p1/versions/v1/elective-groups');
    expect(
      screen.queryByRole('tab', { name: 'Kiểm tra nhất quán' }),
    ).not.toBeInTheDocument();
  });

  it('opens the outcome views of the working version to staff (F-11)', async () => {
    renderPage(PROGRAM, [], ME);
    await openTab('Chuẩn đầu ra');
    expect(await here()).toBe('/programs/p1/versions/v1/plos');
    for (const [name, path] of [
      ['Ma trận học phần–PLO', 'course-plo-matrix'],
      ['Ma trận CLO–PLO', 'clo-plo-matrix'],
    ]) {
      await openTab(name);
      expect(await here()).toBe(`/programs/p1/versions/v1/${path}`);
    }
    expect(
      screen.queryByRole('tab', { name: 'Kiểm tra phủ' }),
    ).not.toBeInTheDocument();
  });

  it('opens the course graph from the analysis tab and hides program health', async () => {
    renderPage(PROGRAM, [], ME);
    await openTab('Phân tích');
    expect(await here()).toBe('/programs/p1/versions/v1/course-graph');
    expect(
      screen.queryByRole('tab', { name: 'Rà soát chất lượng CTĐT' }),
    ).not.toBeInTheDocument();
  });

  it('clears version-specific selection on returning to a cached graph', async () => {
    const graph = (id: string) => `/programs/p1/versions/${id}/course-graph`;
    const { router } = renderPage(
      {
        ...PROGRAM,
        versions: [
          ...PROGRAM.versions,
          { id: 'v2', versionNumber: '1.0', status: 'ACTIVE' },
        ],
      },
      [],
      ME,
      graph('v1'),
      INFO,
    );
    expect(await here()).toBe(graph('v1'));
    await act(async () => {
      await router.navigate(graph('v2'));
    });
    expect(await here()).toBe(graph('v2'));
    const selected = () => screen.getByLabelText('Học phần đang chọn');
    fireEvent.change(selected(), { target: { value: 'v2-only' } });
    expect(selected()).toHaveValue('v2-only');
    await act(async () => {
      await router.navigate(graph('v1'));
    });
    expect(await here()).toBe(graph('v1'));
    expect(selected()).toHaveValue('');
  });

  it('opens the current version when the program has no Draft', async () => {
    renderPage({
      ...PROGRAM,
      draftVersion: null,
      currentVersion: { id: 'v9', versionNumber: '1.0', status: 'ACTIVE' },
      versions: [{ id: 'v9', versionNumber: '1.0', status: 'ACTIVE' }],
    });
    await openTab('Khung chương trình');
    expect(await here()).toBe('/programs/p1/versions/v9/curriculum');
  });

  it('links to the request form when the edit must go through a request', async () => {
    renderPage({ ...PROGRAM, editPath: 'VIA_REQUEST' }, [], {
      ...ME,
      permissions: ['program.view', 'changeRequest.create'],
    });
    const button = await screen.findByRole('button', { name: 'Tạo đề xuất' });
    expect(button.closest('a')).toHaveAttribute(
      'href',
      '/change-requests/new?type=PROGRAM_INFO&targetType=PROGRAM&targetId=p1',
    );
    expect(
      screen.queryByRole('button', { name: 'Sửa thông tin' }),
    ).not.toBeInTheDocument();
  });

  it('hides every edit control from a caller with no edit path, manage right or clone right', async () => {
    renderPage({
      ...PROGRAM,
      editPath: null,
      canManage: false,
      canClone: false,
    });
    await screen.findByText('Thông tin chương trình');
    for (const name of [
      'Sửa thông tin',
      'Tạo đề xuất',
      'Nhân bản',
      'Ngừng sử dụng',
      'Phân công',
    ])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  });

  it('renders track cards with counts, credits, students and a deep link', async () => {
    renderPage(
      {
        ...PROGRAM,
        draftVersion: null,
        currentVersion: { id: 'v9', versionNumber: '1.0', status: 'ACTIVE' },
        versions: [{ id: 'v9', versionNumber: '1.0', status: 'ACTIVE' }],
      },
      [],
      null,
      '/programs/p1',
      null,
      [
        {
          id: 't1',
          trackCode: 'CNPM',
          trackName: 'Công nghệ phần mềm',
          englishName: 'Software Engineering',
          description: 'Hướng phần mềm',
          itemCount: 12,
          compulsoryCredits: '30',
          electiveCredits: '8',
          studentCount: 45,
        },
        {
          id: 't2',
          trackCode: 'HTTT',
          trackName: 'Hệ thống thông tin',
          englishName: null,
          description: null,
          itemCount: 5,
          compulsoryCredits: '0',
          electiveCredits: '0',
          studentCount: 0,
        },
      ],
    );
    expect(await screen.findByText('CNPM')).toBeInTheDocument();
    expect(screen.queryByText(/Software Engineering/)).not.toBeInTheDocument();
    expect(screen.getByText('HTTT')).toBeInTheDocument();
    expect(screen.getByText(/12 học phần/)).toHaveTextContent(
      '12 học phần · BB: 30 TC · TC: 8 TC · 45 SV',
    );
    expect(screen.getByText('5 học phần')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Xem khung học phần' });
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute(
      'href',
      '/programs/p1/versions/v9/curriculum?track=t1',
    );
  });

  it('shows the empty track state with a proposal link on an ACTIVE version', async () => {
    renderPage(
      {
        ...PROGRAM,
        draftVersion: null,
        currentVersion: { id: 'v9', versionNumber: '1.0', status: 'ACTIVE' },
        versions: [{ id: 'v9', versionNumber: '1.0', status: 'ACTIVE' }],
      },
      [],
      { ...ME, permissions: ['program.view', 'changeRequest.create'] },
    );
    expect(
      await screen.findByText(/chưa phân tách định hướng chuyên sâu/),
    ).toBeInTheDocument();
    const button = await screen.findByRole('button', {
      name: 'Tạo đề xuất chỉnh sửa CTĐT',
    });
    expect(button.closest('a')?.getAttribute('href')).toMatch(
      /^\/change-requests\/new\?/,
    );
  });

  it('hides the director actions without canManage', async () => {
    renderPage({ ...PROGRAM, canManage: false }, [director()]);
    expect(await screen.findByText('Nguyễn An')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Kết thúc' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Thu hồi' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Phân công' }),
    ).not.toBeInTheDocument();
  });

  it('lists active rows first and offers end and revoke only on rows still in force', async () => {
    renderPage(PROGRAM, [
      director({
        id: 'old',
        director: { id: 'u2', fullName: 'Trần Bình' },
        validFrom: '2025-01-01',
        validTo: '2025-12-31',
        state: 'EXPIRED',
      }),
      director(),
    ]);
    const card = (await screen.findByText('Trần Bình')).closest('.ant-card')!;
    const rows = within(card as HTMLElement).getAllByRole('row');
    // rows[0] is the header.
    expect(rows[1]).toHaveTextContent('Nguyễn An');
    expect(rows[1]).toHaveTextContent('Đang hiệu lực');
    expect(rows[1]).toHaveTextContent('Kết thúc');
    expect(rows[1]).toHaveTextContent('Thu hồi');
    expect(rows[2]).toHaveTextContent('Trần Bình');
    expect(rows[2]).toHaveTextContent('Đã hết hạn');
    expect(rows[2]).not.toHaveTextContent('Kết thúc');
    expect(rows[2]).not.toHaveTextContent('Thu hồi');
    expect(screen.getByRole('button', { name: 'Phân công' })).toBeEnabled();
  });

  it('offers no assignment on a deactivated program', async () => {
    renderPage({ ...PROGRAM, status: 'INACTIVE' }, []);
    await screen.findByText('Chưa phân công Giám đốc CTĐT');
    expect(
      screen.queryByRole('button', { name: 'Phân công' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Dùng lại' }),
    ).toBeInTheDocument();
  });

  it('asks before deactivating, then posts the action', async () => {
    const { writes } = renderPage();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Ngừng sử dụng' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(writes).toHaveLength(0);
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Ngừng sử dụng' }),
    );
    await waitFor(() =>
      expect(writes).toEqual([
        { url: '/api/programs/p1/deactivate', method: 'POST' },
      ]),
    );
  });

  it('transforms into proposal mode and keeps the copy version on sub-tab navigation', async () => {
    renderPage(PROGRAM, [], ME, '/programs/p1/versions/v_copy/curriculum', {
      id: 'v_copy',
      versionNumber: '1.2',
      status: 'DRAFT',
      sourceRequest: {
        id: 'req123',
        requestCode: 'DX-2026-0113',
        status: 'DRAFT',
      },
    });
    expect(
      await screen.findByText('Bản nháp đề xuất DX-2026-0113'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Quay lại đề xuất DX-2026-0113/ }),
    ).toHaveAttribute('href', '/change-requests/req123/edit');
    expect(
      screen.getByRole('button', { name: 'Về trang soạn đề xuất' }),
    ).toBeInTheDocument();

    // Verify sub-tabs navigation stays on the working copy
    fireEvent.click(screen.getByRole('tab', { name: 'Nhóm tự chọn' }));
    expect(await here()).toBe('/programs/p1/versions/v_copy/elective-groups');
  });

  it('shows applied intake cohorts per version as links only with semester.manage', async () => {
    const programWithCohorts = {
      ...PROGRAM,
      draftVersion: null,
      currentVersion: { id: 'v2', versionNumber: '2.0', status: 'ACTIVE' },
      versions: [
        { id: 'v2', versionNumber: '2.0', status: 'ACTIVE' },
        { id: 'v1', versionNumber: '1.0', status: 'HISTORICAL' },
      ],
      releasedVersions: [
        {
          id: 'v2',
          versionNumber: '2.0',
          status: 'ACTIVE',
          decisionNumber: null,
          releaseYear: 2025,
          cohorts: [
            { id: 'c25', cohortCode: 'K2025', intakeYear: 2025 },
            { id: 'c26', cohortCode: 'K2026', intakeYear: 2026 },
          ],
        },
        {
          id: 'v1',
          versionNumber: '1.0',
          status: 'HISTORICAL',
          decisionNumber: null,
          releaseYear: 2023,
          cohorts: [],
        },
      ],
    };
    renderPage(programWithCohorts, [], {
      ...ME,
      permissions: [...ME.permissions, 'semester.manage'],
    });
    expect(
      await screen.findByText('Khóa tuyển sinh áp dụng'),
    ).toBeInTheDocument();
    const k26 = screen.getByRole('link', { name: 'K2026' });
    const k25 = screen.getByRole('link', { name: 'K2025' });
    expect(k26).toHaveAttribute('href', '/cohorts/c26');
    expect(k25).toHaveAttribute('href', '/cohorts/c25');
    expect(screen.getByText('Chưa gán')).toBeInTheDocument();
  });

  it('renders cohort badges as plain tags without semester.manage permission', async () => {
    renderPage(
      {
        ...PROGRAM,
        draftVersion: null,
        currentVersion: { id: 'v2', versionNumber: '2.0', status: 'ACTIVE' },
        versions: [{ id: 'v2', versionNumber: '2.0', status: 'ACTIVE' }],
        releasedVersions: [
          {
            id: 'v2',
            versionNumber: '2.0',
            status: 'ACTIVE',
            decisionNumber: null,
            releaseYear: 2025,
            cohorts: [{ id: 'c26', cohortCode: 'K2026', intakeYear: 2026 }],
          },
        ],
      },
      [],
      ME,
    );
    expect(await screen.findByText('K2026')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'K2026' })).not.toBeInTheDocument();
  });
});
