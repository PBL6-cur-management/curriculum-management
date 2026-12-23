import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CourseSyllabus } from '../api/syllabi';
import { clo, courseSyllabus, ME, syllabus, week } from '../testFixtures';
import { SyllabusEditorPage } from './SyllabusEditorPage';

// TipTap needs a real layout engine to type into; the form wiring is what these tests cover (the editor has its own test).
vi.mock('../../../shared/components/rich-text/RichTextEditor', () => ({
  RichTextEditor: ({
    value,
    onChange,
    'aria-label': label,
  }: {
    value?: string | null;
    onChange?: (value: string | null) => void;
    'aria-label': string;
  }) => (
    <textarea
      aria-label={label}
      value={value ?? ''}
      onChange={(event) => onChange?.(event.target.value || null)}
    />
  ),
}));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function renderPage(
  data: CourseSyllabus,
  entry: string | string[] = '/courses/c1/syllabus/edit',
) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === '/api/auth/me') return Promise.resolve(json(ME));
    if (init?.method === 'PATCH')
      return Promise.resolve(
        json({
          ...syllabus(),
          ...(JSON.parse(String(init.body)) as object),
        }),
      );
    if (init?.method === 'POST')
      return Promise.resolve(json(week('w9', 1), 201));
    return Promise.resolve(json(data));
  });
  vi.stubGlobal('fetch', fetchMock);
  const router = createMemoryRouter(
    [
      {
        path: '/courses/:courseId/syllabus/edit',
        element: <SyllabusEditorPage />,
      },
      { path: '/courses/:courseId/syllabus', element: <p>Trang đề cương</p> },
      { path: '/courses', element: <p>Danh sách học phần</p> },
      {
        path: '/change-requests/:requestId/edit',
        element: <p>Trang đề xuất</p>,
      },
    ],
    { initialEntries: Array.isArray(entry) ? entry : [entry] },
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
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <RouterProvider router={router} />
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
  return { fetchMock, router };
}

const writes = (fetchMock: ReturnType<typeof vi.fn>, method: string) =>
  fetchMock.mock.calls.filter(
    ([, init]) => (init as RequestInit | undefined)?.method === method,
  );

afterEach(() => vi.unstubAllGlobals());

describe('SyllabusEditorPage', () => {
  it('leaves through the back link without a prompt when nothing changed', async () => {
    renderPage(courseSyllabus());
    fireEvent.click(
      await screen.findByRole('link', { name: 'Về trang đề cương' }),
    );
    expect(await screen.findByText('Trang đề cương')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps edits when leaving is cancelled, and follows the back link when confirmed', async () => {
    renderPage(courseSyllabus());
    fireEvent.change(
      await screen.findByRole('textbox', { name: '10. Mục tiêu của học phần' }),
      {
        target: { value: '<p>Mục tiêu chưa lưu</p>' },
      },
    );
    fireEvent.click(screen.getByRole('link', { name: 'Về trang đề cương' }));
    let dialog = await screen.findByRole('dialog', {
      name: 'Có thay đổi chưa lưu',
    });
    expect(within(dialog).getByText(/Rời trang sẽ bỏ/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ở lại' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole('textbox', { name: '10. Mục tiêu của học phần' }),
    ).toHaveValue('<p>Mục tiêu chưa lưu</p>');
    fireEvent.click(screen.getByRole('link', { name: 'Về trang đề cương' }));
    dialog = await screen.findByRole('dialog', {
      name: 'Có thay đổi chưa lưu',
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Bỏ thay đổi' }),
    );
    expect(await screen.findByText('Trang đề cương')).toBeInTheDocument();
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
  });

  it('guards navigation to another feature and continues to the requested destination', async () => {
    const { router } = renderPage(courseSyllabus());
    fireEvent.change(
      await screen.findByRole('textbox', { name: '10. Mục tiêu của học phần' }),
      {
        target: { value: '<p>Mục tiêu chưa lưu</p>' },
      },
    );
    await act(() => router.navigate('/courses'));
    const dialog = await screen.findByRole('dialog', {
      name: 'Có thay đổi chưa lưu',
    });
    expect(router.state.location.pathname).toBe('/courses/c1/syllabus/edit');
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Bỏ thay đổi' }),
    );
    expect(await screen.findByText('Danh sách học phần')).toBeInTheDocument();
  });

  it('guards history back navigation', async () => {
    const { router } = renderPage(courseSyllabus(), [
      '/courses',
      '/courses/c1/syllabus/edit',
    ]);
    fireEvent.change(
      await screen.findByRole('textbox', { name: '10. Mục tiêu của học phần' }),
      {
        target: { value: '<p>Mục tiêu chưa lưu</p>' },
      },
    );
    await act(() => router.navigate(-1));
    const dialog = await screen.findByRole('dialog', {
      name: 'Có thay đổi chưa lưu',
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Bỏ thay đổi' }),
    );
    expect(await screen.findByText('Danh sách học phần')).toBeInTheDocument();
  });

  it('returns to the change request after confirming unsaved changes', async () => {
    renderPage(courseSyllabus(), '/courses/c1/syllabus/edit?requestId=r1');
    fireEvent.change(
      await screen.findByRole('textbox', { name: '10. Mục tiêu của học phần' }),
      {
        target: { value: '<p>Mục tiêu chưa lưu</p>' },
      },
    );
    fireEvent.click(screen.getByRole('link', { name: 'Về đề xuất' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Có thay đổi chưa lưu',
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Bỏ thay đổi' }),
    );
    expect(await screen.findByText('Trang đề xuất')).toBeInTheDocument();
  });

  it('allows navigation after saving the changes', async () => {
    renderPage(courseSyllabus());
    fireEvent.change(
      await screen.findByRole('textbox', { name: '10. Mục tiêu của học phần' }),
      {
        target: { value: '<p>Mục tiêu mới</p>' },
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nội dung' }));
    await screen.findByText('Đã lưu.');
    fireEvent.click(screen.getByRole('link', { name: 'Về trang đề cương' }));
    expect(await screen.findByText('Trang đề cương')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('warns before unloading only while content has unsaved changes', async () => {
    renderPage(courseSyllabus());
    const objectives = await screen.findByRole('textbox', {
      name: '10. Mục tiêu của học phần',
    });
    const unload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(unload()).toBe(false);
    expect(
      screen.getAllByRole('button', { name: 'Lưu nội dung' }),
    ).toHaveLength(1);
    fireEvent.change(objectives, { target: { value: '<p>Mục tiêu mới</p>' } });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Có thay đổi chưa lưu',
    );
    expect(unload()).toBe(true);
    fireEvent.change(objectives, { target: { value: '' } });
    expect(unload()).toBe(false);
    fireEvent.change(objectives, { target: { value: '<p>Mục tiêu mới</p>' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nội dung' }));
    await screen.findByText('Đã lưu.');
    await waitFor(() => expect(unload()).toBe(false));
    expect(screen.queryByText('Có thay đổi chưa lưu')).not.toBeInTheDocument();
  });

  it('edits the copy of a request: banner, attachments tab enabled, back link keeps the request, opens the tab asked for', async () => {
    const { fetchMock } = renderPage(
      courseSyllabus({
        draft: {
          ...courseSyllabus().draft!,
          sourceRequest: {
            id: 'r1',
            requestCode: 'DX-2026-0001',
            status: 'DRAFT',
          },
        },
      }),
      '/courses/c1/syllabus/edit?requestId=r1&tab=clos',
    );
    expect(
      await screen.findByRole('tab', { name: /Tệp đính kèm/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Bạn đang xem bản nháp/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Về đề xuất' })).toHaveAttribute(
      'href',
      '/change-requests/r1/edit',
    );
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent(
      /CLO|Chuẩn đầu ra/,
    );
    expect(
      fetchMock.mock.calls.some(([url]) =>
        String(url).includes('requestId=r1'),
      ),
    ).toBe(true);
  });

  it('shows an info result instead of the form when the syllabus needs a change request', async () => {
    renderPage(courseSyllabus({ editPath: 'VIA_REQUEST', canEditClos: false }));
    expect(
      await screen.findByText(/không sửa trực tiếp được/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Về trang đề cương' }),
    ).toHaveAttribute('href', '/courses/c1/syllabus');
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('opens only the CLO tab for a CLO-only editor', async () => {
    renderPage(courseSyllabus({ editPath: null, canEditClos: true }));
    expect(
      await screen.findByRole('tab', { selected: true }),
    ).toHaveTextContent('CLO');
    expect(screen.getByRole('tab', { name: 'Nội dung' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('tab', { name: 'Công thức điểm' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('lets a grading-only editor in, with the text tabs off and the formula tab open', async () => {
    renderPage(
      courseSyllabus({
        editPath: null,
        canEditClos: false,
        gradingEditPath: 'DIRECT',
        canEditGradingFormula: true,
      }),
      '/courses/c1/syllabus/edit',
    );
    expect(
      await screen.findByRole('tab', {
        name: 'Công thức điểm',
        selected: true,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Nội dung' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(
      screen.getByRole('tab', { name: 'Ánh xạ đánh giá–CLO' }),
    ).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('shows no form when there is no Draft', async () => {
    renderPage(courseSyllabus({ draft: null }));
    expect(
      await screen.findByText(/không sửa trực tiếp được/),
    ).toBeInTheDocument();
  });

  it('offers six tabs without repetitive shared-syllabus alert banner', async () => {
    renderPage(courseSyllabus());
    expect(
      await screen.findByRole('tab', { name: 'Nội dung' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/dùng chung cho các chương trình sau/),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Nội dung',
      'CLO',
      'Công thức điểm',
      'Ánh xạ đánh giá–CLO',
      '15. Kế hoạch giảng dạy và học',
      'Tệp đính kèm',
    ]);
  });

  it('drops discarded content before the user returns and saves another section', async () => {
    const { fetchMock } = renderPage(courseSyllabus());
    fireEvent.change(await screen.findByLabelText('Lý thuyết'), {
      target: { value: '45 tiết' },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'CLO' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Bỏ thay đổi' }));
    await screen.findByRole('tab', { name: 'CLO', selected: true });
    fireEvent.click(screen.getByRole('tab', { name: 'Nội dung' }));
    expect(await screen.findByLabelText('Lý thuyết')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Trưởng khoa'), {
      target: { value: 'Nguyễn Văn A' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nội dung' }));
    await screen.findByText('Đã lưu.');
    const [, init] = writes(fetchMock, 'PATCH')[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      approvalSigners: { facultyDean: 'Nguyễn Văn A' },
    });
  });

  it('keeps changes typed into submitted fields while the save is pending', async () => {
    const { fetchMock } = renderPage(courseSyllabus());
    const theory = await screen.findByLabelText('Lý thuyết');
    const objectives = screen.getByLabelText('10. Mục tiêu của học phần');
    let finishSave!: (response: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          finishSave = resolve;
        }),
    );
    fireEvent.change(theory, { target: { value: '15 tiết' } });
    fireEvent.change(objectives, { target: { value: 'Bản đầu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nội dung' }));
    await waitFor(() => expect(writes(fetchMock, 'PATCH')).toHaveLength(1));
    fireEvent.change(theory, { target: { value: '30 tiết' } });
    fireEvent.change(objectives, { target: { value: 'Bản tiếp theo' } });
    finishSave(
      json(
        syllabus({
          timeAllocation: { theory: '15 tiết' },
          objectives: 'Bản đầu',
        }),
      ),
    );
    await screen.findByText('Đã lưu.');
    expect(theory).toHaveValue('30 tiết');
    expect(objectives).toHaveValue('Bản tiếp theo');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Có thay đổi chưa lưu',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nội dung' }));
    await waitFor(() => expect(writes(fetchMock, 'PATCH')).toHaveLength(2));
    const [, init] = writes(fetchMock, 'PATCH')[1] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      objectives: 'Bản tiếp theo',
      timeAllocation: { theory: '30 tiết' },
    });
  });

  it('says nothing changed instead of sending an empty save', async () => {
    const { fetchMock } = renderPage(courseSyllabus());
    fireEvent.click(
      await screen.findByRole('button', { name: 'Lưu nội dung' }),
    );
    expect(
      await screen.findByText('Chưa có thay đổi để lưu.'),
    ).toBeInTheDocument();
    expect(writes(fetchMock, 'PATCH')).toHaveLength(0);
  });

  it('sends only the section that changed (D7)', async () => {
    const { fetchMock } = renderPage(
      courseSyllabus({
        draft: syllabus({ englishDescription: '<p>Existing description</p>' }),
      }),
    );
    fireEvent.change(
      await screen.findByRole('textbox', { name: '10. Mục tiêu của học phần' }),
      { target: { value: '<p>Mục tiêu mới</p>' } },
    );
    expect(screen.queryByLabelText(/tiếng Anh/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nội dung' }));
    await waitFor(() => expect(writes(fetchMock, 'PATCH')).toHaveLength(1));
    const [url, init] = writes(fetchMock, 'PATCH')[0] as [string, RequestInit];
    expect(url).toBe('/api/syllabi/s1');
    expect(JSON.parse(String(init.body))).toEqual({
      objectives: '<p>Mục tiêu mới</p>',
    });
    expect(await screen.findByText('Đã lưu.')).toBeInTheDocument();
  });

  it('saves timeAllocation strings including TC/tiết text and warns before switching tabs when dirty', async () => {
    const { fetchMock } = renderPage(courseSyllabus());
    const theoryInput = await screen.findByLabelText('Lý thuyết');
    const practiceInput = screen.getByLabelText('Thực hành/Thí nghiệm');
    fireEvent.change(theoryInput, {
      target: { value: ' 2.0 TC (30 tiết) ' },
    });
    fireEvent.change(practiceInput, {
      target: { value: '15 tiết' },
    });

    fireEvent.click(screen.getByRole('tab', { name: 'CLO' }));
    expect(
      await screen.findByRole('dialog', { name: 'Có thay đổi chưa lưu' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ở lại' }));

    fireEvent.click(screen.getByRole('button', { name: 'Lưu nội dung' }));
    await waitFor(() => expect(writes(fetchMock, 'PATCH')).toHaveLength(1));
    const [, init] = writes(fetchMock, 'PATCH')[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      timeAllocation: {
        theory: '2.0 TC (30 tiết)',
        practice: '15 tiết',
      },
    });
  });

  it('refuses a week without content and sends nothing', async () => {
    const { fetchMock } = renderPage(courseSyllabus());
    fireEvent.click(
      await screen.findByRole('tab', { name: '15. Kế hoạch giảng dạy và học' }),
    );
    fireEvent.click(await screen.findByRole('button', { name: /Thêm tuần/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(
      within(dialog).getByRole('textbox', { name: 'Tuần / Buổi' }),
      {
        target: { value: 'Tuần 1' },
      },
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    expect(
      await within(dialog).findByText('Nội dung tuần không được để trống.'),
    ).toBeInTheDocument();
    expect(writes(fetchMock, 'POST')).toHaveLength(0);
  });

  it('adds a week with its label and content', async () => {
    const { fetchMock } = renderPage(courseSyllabus());
    fireEvent.click(
      await screen.findByRole('tab', { name: '15. Kế hoạch giảng dạy và học' }),
    );
    fireEvent.click(await screen.findByRole('button', { name: /Thêm tuần/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(
      within(dialog).getByRole('textbox', { name: 'Tuần / Buổi' }),
      {
        target: { value: 'Tuần 1' },
      },
    );
    fireEvent.change(
      within(dialog).getByRole('textbox', { name: 'Nội dung chi tiết' }),
      {
        target: { value: '<p>Giới thiệu</p>' },
      },
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(writes(fetchMock, 'POST')).toHaveLength(1));
    const [url, init] = writes(fetchMock, 'POST')[0] as [string, RequestInit];
    expect(url).toBe('/api/syllabi/s1/weekly-contents');
    expect(JSON.parse(String(init.body))).toEqual({
      weekLabel: 'Tuần 1',
      content: '<p>Giới thiệu</p>',
      teachingActivities: null,
      assessmentRefs: null,
      cloIds: [],
    });
  });

  it('lists the weeks already saved', async () => {
    renderPage(
      courseSyllabus({
        draft: syllabus({ weeklyContents: [week('w1', 1), week('w2', 2)] }),
      }),
    );
    fireEvent.click(
      await screen.findByRole('tab', { name: '15. Kế hoạch giảng dạy và học' }),
    );
    expect(await screen.findByText('Nội dung w1')).toBeInTheDocument();
    expect(screen.getByText('Nội dung w2')).toBeInTheDocument();
  });

  it('shows each weekly row with the CLOs it covers and saves the CLOs picked', async () => {
    const clos = [clo('a', 1), clo('b', 2), clo('c', 3)];
    const { fetchMock } = renderPage(
      courseSyllabus({
        draft: syllabus({
          clos,
          weeklyContents: [week('w1', 1, { cloIds: ['a', 'c'] })],
        }),
      }),
    );
    fireEvent.click(
      await screen.findByRole('tab', { name: '15. Kế hoạch giảng dạy và học' }),
    );
    expect(await screen.findByText('CLO1, CLO3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Thêm tuần/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(
      within(dialog).getByRole('textbox', { name: 'Tuần / Buổi' }),
      {
        target: { value: 'Tuần 2' },
      },
    );
    fireEvent.change(
      within(dialog).getByRole('textbox', { name: 'Nội dung chi tiết' }),
      { target: { value: '<p>x</p>' } },
    );
    fireEvent.mouseDown(within(dialog).getByLabelText('CLO đạt được'));
    fireEvent.click(await screen.findByTitle('Mô tả b'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(writes(fetchMock, 'POST')).toHaveLength(1));
    const [, init] = writes(fetchMock, 'POST')[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ cloIds: ['b'] });
  });

  describe('CLO tab', () => {
    it('is off for a caller who cannot edit CLOs', async () => {
      renderPage(courseSyllabus({ canEditClos: false }));
      expect(await screen.findByRole('tab', { name: 'CLO' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('lists the CLOs and names the programs a delete would unlink', async () => {
      renderPage(
        courseSyllabus({
          draft: syllabus({
            clos: [
              clo('a', 1, {
                linkedPrograms: ['CNTT', 'KTPM'],
                englishDescription: 'Existing CLO description',
              }),
              clo('b', 2),
            ],
          }),
        }),
      );
      fireEvent.click(await screen.findByRole('tab', { name: 'CLO' }));
      expect(await screen.findByText('Mô tả a')).toBeInTheDocument();
      expect(screen.queryByText('Mô tả (tiếng Anh)')).not.toBeInTheDocument();
      expect(
        screen.queryByText('Existing CLO description'),
      ).not.toBeInTheDocument();
      const row = screen.getByText('CLO1').closest('tr')!;
      fireEvent.click(within(row).getByRole('button', { name: 'Xóa' }));
      expect(
        await screen.findByText(
          'CLO này đang gắn PLO ở chương trình CNTT, KTPM; xóa sẽ xóa các liên kết đó.',
        ),
      ).toBeInTheDocument();
    });

    it('adds a CLO with its code and Vietnamese description', async () => {
      const { fetchMock } = renderPage(courseSyllabus());
      fireEvent.click(await screen.findByRole('tab', { name: 'CLO' }));
      fireEvent.click(await screen.findByRole('button', { name: /Thêm CLO/ }));
      const dialog = await screen.findByRole('dialog');
      fireEvent.change(within(dialog).getByLabelText('Mã CLO'), {
        target: { value: 'clo1' },
      });
      expect(
        within(dialog).queryByLabelText(/tiếng Anh/),
      ).not.toBeInTheDocument();
      fireEvent.change(within(dialog).getByLabelText('Mô tả'), {
        target: { value: 'Giải thích được' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
      await waitFor(() => expect(writes(fetchMock, 'POST')).toHaveLength(1));
      const [url, init] = writes(fetchMock, 'POST')[0] as [string, RequestInit];
      expect(url).toBe('/api/syllabi/s1/clos');
      expect(JSON.parse(String(init.body))).toEqual({
        cloCode: 'clo1',
        description: 'Giải thích được',
        englishDescription: null,
        cognitiveLevel: null,
        knowledgeLevel: null,
        skillLevel: null,
        autonomyLevel: null,
        piIndicators: null,
      });
    });

    it('preserves the hidden English description when editing a CLO', async () => {
      const { fetchMock } = renderPage(
        courseSyllabus({
          draft: syllabus({
            clos: [
              clo('a', 1, { englishDescription: 'Existing CLO description' }),
            ],
          }),
        }),
      );
      fireEvent.click(await screen.findByRole('tab', { name: 'CLO' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Sửa' }));
      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).queryByLabelText(/tiếng Anh/),
      ).not.toBeInTheDocument();
      fireEvent.change(within(dialog).getByLabelText('Mô tả'), {
        target: { value: 'Mô tả cập nhật' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
      await waitFor(() => expect(writes(fetchMock, 'PATCH')).toHaveLength(1));
      const [url, init] = writes(fetchMock, 'PATCH')[0] as [
        string,
        RequestInit,
      ];
      expect(url).toBe('/api/clos/a');
      expect(JSON.parse(String(init.body))).toMatchObject({
        description: 'Mô tả cập nhật',
        englishDescription: 'Existing CLO description',
      });
    });
  });
});
