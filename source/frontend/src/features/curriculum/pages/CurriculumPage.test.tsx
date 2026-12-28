import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Curriculum } from '../api/curriculum';
import { curriculum as fixture, item, trackFixture } from '../testFixtures';
import { CurriculumPage } from './CurriculumPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function renderPage(
  data: Curriculum = fixture(),
  status = 200,
  search = '',
  permissions = ['changeRequest.create'],
  roles: string[] = [],
) {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/auth/me')
        return Promise.resolve(
          json({ permissions, roles: roles.map((roleCode) => ({ roleCode })) }),
        );
      if (url === '/api/program-versions/v1/curriculum')
        return Promise.resolve(json(status === 200 ? data : {}, status));
      if (
        url.startsWith('/api/program-versions/') &&
        url.endsWith('/curriculum')
      )
        return new Promise<Response>(() => {});
      return Promise.resolve(
        json({ items: [], total: 0, page: 1, pageSize: 20 }),
      );
    }),
  );
  const router = createMemoryRouter(
    [
      {
        path: '/programs/:programId/versions/:versionId/curriculum',
        element: <CurriculumPage />,
      },
    ],
    { initialEntries: [`/programs/p1/versions/v1/curriculum${search}`] },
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
  return router;
}

const bodyRows = () => screen.getAllByRole('row').slice(1);
const courseCodes = () =>
  bodyRows()
    .map((row) => /MAT101|PHY101|IT301/.exec(row.textContent ?? '')?.[0])
    .filter(Boolean);

// jsdom has no layout, hence no scrollIntoView; the ?focus effect calls it.
Element.prototype.scrollIntoView = vi.fn();

afterEach(() => vi.unstubAllGlobals());

describe('CurriculumPage', () => {
  it.each(['DRAFT', 'ACTIVE'] as const)(
    'hides Excel actions on %s even with the import/export permission',
    async (status) => {
      const data = fixture();
      data.version.status = status;
      renderPage(data, 200, '', ['curriculum.importExportExcel']);
      await screen.findByText('MAT101');
      expect(
        screen.queryByRole('button', { name: /Excel/ }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: /Excel/ }),
      ).not.toBeInTheDocument();
    },
  );
  it('lists the rows in TT order with every Excel column and the exact totals', async () => {
    renderPage();
    await screen.findByText('MAT101');
    const table = screen.getAllByRole('table')[0];
    const rows = within(table)
      .getAllByRole('row')
      .filter((row) => row.querySelector('td'));
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('MAT101');
    expect(rows[1]).toHaveTextContent('PHY101');
    expect(rows[1]).toHaveTextContent('2.5');
    expect(rows[2]).toHaveTextContent('Tự chọn');
    expect(rows[2]).toHaveTextContent('TC1');
    for (const header of ['TT', 'Mã HP', 'HT ĐA', 'TQ ĐA', 'Học', 'Chuyển'])
      expect(
        within(table).getByRole('columnheader', { name: header }),
      ).toBeInTheDocument();
    // Per-semester totals come from the server; the grand total is added without float drift (5.5 + 0 + 3 + 0).
    expect(await screen.findByText('Tín chỉ theo học kỳ')).toBeInTheDocument();
    // The program line counts the elective group by its minimum, not every row (US-029 AC1).
    expect(screen.getByText(/11\.5 \/ 150/)).toBeInTheDocument();
    expect(screen.getByText('Lệch khai báo')).toBeInTheDocument();
    expect(screen.getByText('Tín chỉ theo khối kiến thức')).toBeInTheDocument();
  });

  it('hides compulsory rows and the drag handles when filtering by "Tự chọn"', async () => {
    renderPage();
    await screen.findByText('MAT101');
    expect(screen.getAllByLabelText('Kéo để đổi thứ tự')).toHaveLength(3);
    fireEvent.click(
      screen.getByText('Tự chọn', { selector: '.ant-segmented-item-label' }),
    );
    expect(courseCodes()).toEqual(['IT301']);
    expect(
      screen.queryByLabelText('Kéo để đổi thứ tự'),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
    expect(courseCodes()).toEqual(['MAT101', 'PHY101', 'IT301']);
    expect(screen.getAllByLabelText('Kéo để đổi thứ tự')).toHaveLength(3);
  });

  it('allows filtering after following a focus link', async () => {
    const scroll = vi.mocked(Element.prototype.scrollIntoView);
    scroll.mockClear();
    renderPage(fixture(), 200, '?focus=i-PHY101');
    await screen.findByText('PHY101');
    expect(scroll.mock.contexts).toContain(
      document.getElementById('curriculum-item-i-PHY101'),
    );
    fireEvent.change(
      screen.getByPlaceholderText('Tìm theo mã hoặc tên học phần'),
      { target: { value: 'MAT101' } },
    );
    expect(courseCodes()).toEqual(['MAT101']);
  });

  it('searches code and name while ignoring case', async () => {
    renderPage();
    await screen.findByText('MAT101');
    fireEvent.change(
      screen.getByPlaceholderText('Tìm theo mã hoặc tên học phần'),
      {
        target: { value: 'GIẢI' },
      },
    );
    expect(courseCodes()).toEqual(['MAT101']);
  });

  it('offers no drag handle to a caller who cannot reorder', async () => {
    renderPage(fixture({ canEditStructure: false, editPath: null }));
    await screen.findByText('MAT101');
    expect(
      screen.queryByLabelText('Kéo để đổi thứ tự'),
    ).not.toBeInTheDocument();
  });

  it('shows the add button on an editable program', async () => {
    renderPage();
    expect(
      await screen.findByRole('button', { name: 'Thêm học phần' }),
    ).toBeEnabled();
  });

  it('links to the request form instead of editing once the program is released', async () => {
    renderPage(
      fixture({
        canAddItems: false,
        canEditStructure: false,
        editPath: 'VIA_REQUEST',
        items: [item('MAT101', 'Giải tích 1', { canEdit: false })],
      }),
    );
    const request = await screen.findByRole('button', { name: 'Tạo đề xuất' });
    expect(request.closest('a')).toHaveAttribute(
      'href',
      '/change-requests/new?type=CURRICULUM&targetType=PROGRAM&targetId=p1',
    );
    expect(
      screen.queryByRole('button', { name: 'Thêm học phần' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Sửa' }),
    ).not.toBeInTheDocument();
  });

  it('shows row actions only on rows the server says the caller may edit', async () => {
    renderPage(
      fixture({
        items: [
          item('MAT101', 'Giải tích 1'),
          item('PHY101', 'Vật lý 1', { canEdit: false }),
        ],
      }),
    );
    await screen.findByText('MAT101');
    fireEvent.click(
      screen.getByRole('button', { name: 'Thao tác học phần MAT101' }),
    );
    expect(
      await screen.findByRole('menuitem', { name: /Sửa/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: /Điều kiện/ }),
    ).toBeInTheDocument();

    // Open read-only row menu and confirm only syllabus is offered.
    fireEvent.click(
      screen.getByRole('button', { name: 'Thao tác học phần PHY101' }),
    );
    const menus = await screen.findAllByRole('menu');
    const phyMenu = menus[menus.length - 1];
    expect(
      within(phyMenu).getByRole('link', { name: 'Đề cương' }),
    ).toBeInTheDocument();
    expect(
      within(phyMenu).queryByRole('menuitem', { name: /Sửa/ }),
    ).not.toBeInTheDocument();
    expect(
      within(phyMenu).queryByRole('menuitem', { name: /Điều kiện/ }),
    ).not.toBeInTheDocument();
  });

  it('lists the warnings with "Xem" on the ones that name a row (KB-016, KB-019)', async () => {
    renderPage(
      fixture({
        warnings: [
          {
            code: 'EMPTY_SEMESTER',
            severity: 'INFO',
            message: 'Học kỳ 2 chưa có học phần nào.',
            semester: 2,
            itemId: null,
            groupId: null,
          },
          {
            code: 'REQUISITE_NOT_EARLIER',
            severity: 'HIGH',
            message: 'IT301 cần MAT101 trước.',
            semester: 3,
            itemId: 'i-IT301',
            groupId: null,
          },
        ],
      }),
    );
    const list = await screen.findByRole('list', {
      name: 'Cảnh báo của khung',
    });
    const entries = within(list).getAllByRole('listitem');
    // High-severity warnings come first.
    expect(entries[0]).toHaveTextContent('IT301 cần MAT101 trước.');
    expect(
      within(entries[0]).getByRole('button', { name: 'Xem' }),
    ).toBeInTheDocument();
    expect(entries[1]).toHaveTextContent('Học kỳ 2 chưa có học phần nào.');
    expect(
      within(entries[1]).queryByRole('button', { name: 'Xem' }),
    ).not.toBeInTheDocument();
    fireEvent.change(
      screen.getByPlaceholderText('Tìm theo mã hoặc tên học phần'),
      { target: { value: 'MAT101' } },
    );
    expect(courseCodes()).toEqual(['MAT101']);
    fireEvent.click(within(entries[0]).getByRole('button', { name: 'Xem' }));
    expect((await screen.findByText('IT301')).closest('tr')).toHaveClass(
      'ant-table-row-selected',
    );
  });

  it.each([2, 3])(
    'marks only later prerequisites (source semester %i, EC-10)',
    async (sourceSemester) => {
      renderPage(
        fixture({
          items: [
            item('IT301', 'Mạng máy tính', {
              plannedSemester: 2,
              requisites: [
                {
                  id: 'r1',
                  relationType: 'PREREQUISITE',
                  minScore: '2',
                  sourceSemester,
                  sourceCourse: {
                    id: 'c-MAT101',
                    courseCode: 'MAT101',
                    courseName: 'Giải tích 1',
                    credits: '3',
                    status: 'ACTIVE',
                  },
                },
              ],
            }),
          ],
        }),
      );
      expect(await screen.findByText(/Tiên quyết: MAT101/)).toBeInTheDocument();
      expect(screen.getByText(/≥ 2/)).toBeInTheDocument();
      const tag = screen.getByText(/Tiên quyết: MAT101/).closest('.ant-tag');
      if (sourceSemester === 3) expect(tag).toHaveClass('ant-tag-error');
      else expect(tag).not.toHaveClass('ant-tag-error');
    },
  );

  it('shows every semester as a card in the by-semester view, an empty one saying so', async () => {
    renderPage();
    await screen.findByText('MAT101');
    fireEvent.click(
      screen.getByText('Theo học kỳ', {
        selector: '.ant-segmented-item-label',
      }),
    );
    expect(await screen.findByText(/Học kỳ 1 — 5.5 TC/)).toBeInTheDocument();
    expect(screen.getByText(/Học kỳ 2 — 0 TC/)).toBeInTheDocument();
    expect(screen.getByText(/Học kỳ 4 — 0 TC/)).toBeInTheDocument();
    expect(screen.getAllByText('Chưa có học phần')).toHaveLength(2);
    fireEvent.click(
      screen.getByRole('button', { name: 'Thao tác học phần MAT101' }),
    );
    expect(
      await screen.findByRole('link', { name: 'Đề cương' }),
    ).toHaveAttribute('href', '/courses/c-MAT101/syllabus');
  });

  it('highlights the row named by ?focus and shows errors before warnings', async () => {
    renderPage(
      fixture({
        warnings: [
          {
            code: 'REQUISITE_NOT_EARLIER',
            severity: 'HIGH',
            message: 'Cảnh báo một.',
            semester: 3,
            itemId: 'i-IT301',
            groupId: null,
          },
          {
            code: 'REQUISITE_CYCLE',
            severity: 'ERROR',
            message: 'Vòng điều kiện: A → B → A.',
            semester: 1,
            itemId: 'i-MAT101',
            groupId: null,
          },
        ],
      }),
      200,
      '?focus=i-PHY101',
    );
    const row = (await screen.findByText('PHY101')).closest('tr');
    expect(row).toHaveClass('ant-table-row-selected');
    const entries = within(
      screen.getByRole('list', { name: 'Cảnh báo của khung' }),
    ).getAllByRole('listitem');
    expect(entries[0]).toHaveTextContent('Vòng điều kiện');
  });

  it('says so when the version cannot be found', async () => {
    renderPage(fixture(), 404);
    expect(
      await screen.findByText('Không tìm thấy khung chương trình'),
    ).toBeInTheDocument();
  });

  it('tags a row without a syllabus and links every row to its syllabus, even a read-only one (EC-44)', async () => {
    renderPage(
      fixture({
        items: [
          item('MAT101', 'Giải tích 1', { hasSyllabus: false, canEdit: false }),
          item('PHY101', 'Vật lý 1', {
            displayOrder: 2,
            sortOrder: 2,
            hasSyllabus: true,
            canEdit: false,
          }),
        ],
      }),
    );
    await screen.findByText('Giải tích 1');
    expect(screen.getAllByText('Chưa có đề cương')).toHaveLength(1);
    fireEvent.click(
      screen.getByRole('button', { name: 'Thao tác học phần MAT101' }),
    );
    expect(
      await screen.findByRole('link', { name: 'Đề cương' }),
    ).toHaveAttribute('href', '/courses/c-MAT101/syllabus');
    fireEvent.click(
      screen.getByRole('button', { name: 'Thao tác học phần PHY101' }),
    );
    const links = await screen.findAllByRole('link', { name: 'Đề cương' });
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/courses/c-MAT101/syllabus',
      '/courses/c-PHY101/syllabus',
    ]);
  });

  it('filters items by ProgramTrack, renders track tags, and creates a new track', async () => {
    const cnpm = trackFixture();
    const httt = trackFixture({
      id: 't-httt',
      trackCode: 'HTTT',
      trackName: 'Hệ thống thông tin',
    });
    renderPage(
      fixture({
        tracks: [cnpm, httt],
        items: [
          item('MAT101', 'Giải tích 1', { track: null }),
          item('IT301', 'Mạng máy tính', {
            track: {
              id: 't-cnpm',
              trackCode: 'CNPM',
              trackName: 'Công nghệ phần mềm',
            },
          }),
        ],
      }),
    );
    expect(
      await screen.findByText('CNPM', { selector: 'strong' }),
    ).toBeInTheDocument();
    expect(courseCodes()).toEqual(['MAT101', 'IT301']);

    fireEvent.click(screen.getByRole('button', { name: /Khung chung/ }));
    expect(courseCodes()).toEqual(['MAT101']);

    fireEvent.click(screen.getByRole('button', { name: /CNPM/ }));
    // Default includes common-frame courses alongside the selected track.
    expect(courseCodes()).toEqual(['MAT101', 'IT301']);

    fireEvent.click(
      screen.getByRole('button', { name: 'Chỉ môn định hướng' }),
    );
    expect(courseCodes()).toEqual(['IT301']);

    const fetchMock = vi.mocked(fetch);
    const original = fetchMock.getMockImplementation()!;
    const trackWrites: { method: string; url: string; body: unknown }[] = [];
    fetchMock.mockImplementation((input, init) => {
      const url = String(input);
      if (init?.method === 'POST' && url.endsWith('/tracks')) {
        trackWrites.push({
          method: init.method,
          url,
          body: JSON.parse(String(init.body)),
        });
        return Promise.resolve(json(cnpm));
      }
      return original(input, init);
    });

    fireEvent.click(screen.getByRole('button', { name: /Thêm định hướng/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Mã định hướng'), {
      target: { value: 'ATTT' },
    });
    fireEvent.change(within(dialog).getByLabelText('Tên định hướng'), {
      target: { value: 'An toàn thông tin' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await vi.waitFor(() => expect(trackWrites).toHaveLength(1));
    expect(trackWrites[0]).toEqual({
      method: 'POST',
      url: '/api/program-versions/v1/tracks',
      body: expect.objectContaining({
        trackCode: 'ATTT',
        trackName: 'An toàn thông tin',
      }),
    });
  });

  it('keeps the single Tạo đề xuất button without a duplicate track-bar proposal box on an ACTIVE version without tracks', async () => {
    const base = fixture();
    renderPage(
      fixture({
        canAddItems: false,
        canEditStructure: false,
        editPath: 'VIA_REQUEST',
        tracks: [],
        version: { ...base.version, status: 'ACTIVE' },
      }),
    );
    expect(
      await screen.findByRole('button', { name: 'Tạo đề xuất' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Tạo đề xuất thêm chuyên ngành'),
    ).not.toBeInTheDocument();
  });

  it('checks the selected track against declared credits independently', async () => {
    const first = trackFixture();
    const second = trackFixture({
      id: 't2',
      trackCode: 'HTTT',
      trackName: 'Hệ thống thông tin',
    });
    const credits = fixture().programCredits;
    renderPage(
      fixture({
        tracks: [first, second],
        trackCredits: [
          { trackId: first.id, ...credits },
          {
            trackId: second.id,
            computed: credits.declared,
            declared: credits.declared,
            mismatch: false,
          },
        ],
      }),
      200,
      '?track=t2',
    );
    expect(await screen.findByText('Khớp khai báo')).toBeInTheDocument();
    expect(screen.getByText('Khung chung + HTTT')).toBeInTheDocument();
    expect(screen.getByText('150 / 150')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /CNPM/ }));
    expect(screen.getByText('Lệch khai báo')).toBeInTheDocument();
    expect(screen.getByText('Khung chung + CNPM')).toBeInTheDocument();
    expect(screen.getByText('11.5 / 150')).toBeInTheDocument();
  });

  it('shows common-only totals when clicking Khung chung instead of falling back to the first track', async () => {
    const first = trackFixture();
    const second = trackFixture({
      id: 't2',
      trackCode: 'HTTT',
      trackName: 'Hệ thống thông tin',
    });
    renderPage(
      fixture({
        tracks: [first, second],
        commonCredits: { compulsory: '149', elective: '21', total: '170' },
        trackCredits: [
          {
            trackId: first.id,
            computed: { compulsory: '151', elective: '31', total: '182' },
            declared: { compulsory: '151', elective: '31', total: '182' },
            mismatch: false,
            trackComputed: { compulsory: '2', elective: '10', total: '12' },
            trackDeclared: { compulsory: '2', elective: '10', total: '12' },
          },
          {
            trackId: second.id,
            computed: { compulsory: '149', elective: '31', total: '180' },
            declared: { compulsory: '149', elective: '31', total: '180' },
            mismatch: false,
            trackComputed: { compulsory: '0', elective: '10', total: '10' },
            trackDeclared: { compulsory: '0', elective: '10', total: '10' },
          },
        ],
      }),
      200,
      '?track=t-cnpm',
    );
    expect(await screen.findByText('Khung chung + CNPM')).toBeInTheDocument();
    expect(screen.getByText('182 / 182')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Khung chung/ }));
    expect(screen.queryByText('Khung chung + CNPM')).not.toBeInTheDocument();
    expect(screen.queryByText('182 / 182')).not.toBeInTheDocument();
    expect(screen.getByText('170')).toBeInTheDocument();
    expect(screen.getByText('149')).toBeInTheDocument();
  });

  it('pre-filters the table by the ?track= URL param', async () => {
    const cnpm = trackFixture();
    const httt = trackFixture({
      id: 't-httt',
      trackCode: 'HTTT',
      trackName: 'Hệ thống thông tin',
    });
    renderPage(
      fixture({
        tracks: [cnpm, httt],
        items: [
          item('MAT101', 'Giải tích 1', { track: null }),
          item('IT301', 'Mạng máy tính', {
            track: {
              id: 't-cnpm',
              trackCode: 'CNPM',
              trackName: 'Công nghệ phần mềm',
            },
          }),
          item('PHY101', 'Vật lý 1', {
            track: {
              id: 't-httt',
              trackCode: 'HTTT',
              trackName: 'Hệ thống thông tin',
            },
          }),
        ],
      }),
      200,
      '?track=t-cnpm',
    );
    await screen.findByText('Mạng máy tính');
    // Shows common-frame + CNPM by default, excluding HTTT.
    expect(courseCodes()).toEqual(['MAT101', 'IT301']);
    fireEvent.click(
      screen.getByRole('button', { name: 'Chỉ môn định hướng' }),
    );
    expect(courseCodes()).toEqual(['IT301']);
  });

  it('bulk-assigns selected items to a track', async () => {
    const cnpm = trackFixture();
    renderPage(fixture({ tracks: [cnpm] }));
    fireEvent.click(
      await screen.findByRole('button', {
        name: /Gán học phần/,
      }),
    );
    const dialog = await screen.findByRole('dialog');
    const fetchMock = vi.mocked(fetch);
    const original = fetchMock.getMockImplementation()!;
    const writes: { url: string; body: unknown }[] = [];
    fetchMock.mockImplementation((input, init) => {
      const url = String(input);
      if (init?.method === 'POST' && url.endsWith('/tracks/bulk-assign')) {
        writes.push({ url, body: JSON.parse(String(init.body)) });
        return Promise.resolve(json({ updated: 1, created: 0, skipped: 0 }));
      }
      return original(input, init);
    });
    const rows = within(dialog).getAllByRole('row');
    expect(
      within(dialog).queryByRole('button', { name: /Chọn tất cả/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(within(rows[1]).getByRole('checkbox'));
    expect(within(dialog).getByText('Đã chọn 1 học phần')).toBeInTheDocument();
    expect(within(dialog).getByText('3 TC')).toBeInTheDocument();
    fireEvent.mouseDown(within(dialog).getByLabelText('Định hướng đích'));
    const options = await screen.findAllByText('CNPM — Công nghệ phần mềm');
    fireEvent.click(options[options.length - 1]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gán' }));
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0].url).toBe('/api/program-versions/v1/tracks/bulk-assign');
    expect(writes[0].body).toEqual({
      itemIds: ['i-MAT101'],
      trackIds: ['t-cnpm'],
      mode: 'MOVE',
    });
  });

  it('blocks bulk-assign when projected compulsory credits exceed track limit', async () => {
    const cnpm = trackFixture({ compulsoryCredits: '2', electiveCredits: '6' });
    renderPage(fixture({ tracks: [cnpm] }));
    fireEvent.click(
      await screen.findByRole('button', {
        name: /Gán học phần/,
      }),
    );
    const dialog = await screen.findByRole('dialog');
    const rows = within(dialog).getAllByRole('row');
    fireEvent.click(within(rows[1]).getByRole('checkbox'));
    fireEvent.mouseDown(within(dialog).getByLabelText('Định hướng đích'));
    const options = await screen.findAllByText('CNPM — Công nghệ phần mềm');
    fireEvent.click(options[options.length - 1]);
    expect(
      await within(dialog).findByText(
        /Định hướng CNPM vượt định mức tín chỉ bắt buộc \(3 \/ 2 TC\)/,
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Gán' })).toBeDisabled();
  });

  it('edits credits and semesterCount inside curriculum via Sửa tín chỉ & học kỳ modal', async () => {
    renderPage(fixture());
    fireEvent.click(
      await screen.findByRole('button', { name: /Sửa tín chỉ & học kỳ/ }),
    );
    const dialog = await screen.findByRole('dialog');
    const fetchMock = vi.mocked(fetch);
    const original = fetchMock.getMockImplementation()!;
    const writes: { url: string; body: unknown }[] = [];
    fetchMock.mockImplementation((input, init) => {
      const url = String(input);
      if (init?.method === 'PATCH' && url.endsWith('/info')) {
        writes.push({ url, body: JSON.parse(String(init.body)) });
        return Promise.resolve(
          json({
            id: 'v1',
            semesterCount: 8,
            totalCredits: '130',
            compulsoryCredits: '122',
            electiveCredits: '8',
          }),
        );
      }
      return original(input, init);
    });
    fireEvent.change(within(dialog).getByLabelText('Số học kỳ'), {
      target: { value: '8' },
    });
    fireEvent.change(within(dialog).getByLabelText('Tổng số tín chỉ'), {
      target: { value: '130' },
    });
    fireEvent.change(within(dialog).getByLabelText('Tín chỉ bắt buộc'), {
      target: { value: '122' },
    });
    fireEvent.change(within(dialog).getByLabelText('Tín chỉ tự chọn'), {
      target: { value: '8' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      url: '/api/program-versions/v1/info',
      body: {
        semesterCount: 8,
        totalCredits: '130',
        compulsoryCredits: '122',
        electiveCredits: '8',
      },
    });
  });
});
