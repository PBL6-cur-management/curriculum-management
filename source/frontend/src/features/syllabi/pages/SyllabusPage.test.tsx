import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CourseSyllabusInlineSection } from '../../courses/components/CourseSyllabusInlineSection';
import type { CourseSyllabus } from '../api/syllabi';
import { attachment, clo, courseSyllabus, ME, syllabus } from '../testFixtures';
import { SyllabusPage } from './SyllabusPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function renderPage(
  data: CourseSyllabus | Response,
  respond: (url: string, init?: RequestInit) => Response | undefined = () =>
    undefined,
  { embedded = false, search = '' } = {},
) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const custom = respond(url, init);
    if (custom) return Promise.resolve(custom);
    if (url === '/api/auth/me') return Promise.resolve(json(ME));
    if (url === `/api/courses/c1/syllabus${search}`)
      return Promise.resolve(data instanceof Response ? data : json(data));
    return Promise.resolve(json({}));
  });
  vi.stubGlobal('fetch', fetchMock);
  const router = createMemoryRouter(
    [
      {
        path: '/courses/:courseId/syllabus',
        element: embedded ? (
          <CourseSyllabusInlineSection courseId="c1" />
        ) : (
          <SyllabusPage />
        ),
      },
      { path: '/courses/:courseId/syllabus/edit', element: <p>Màn sửa</p> },
    ],
    { initialEntries: [`/courses/c1/syllabus${search}`] },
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
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('SyllabusPage', () => {
  it.each([false, true])(
    'shows the pending-only revision and its original request (embedded=%s)',
    async (embedded) => {
      const pending = syllabus({
        id: 'pending',
        status: 'PENDING',
        revisionNumber: 3,
        effectiveSemester: {
          id: 's2',
          semesterCode: '2710',
          academicYear: '2027-2028',
          termInYear: 1,
          startDate: '2027-09-01',
          startDateEstimated: false,
        },
      });
      renderPage(
        courseSyllabus({
          draft: null,
          published: null,
          pendingRevisions: [pending],
        }),
        (url) =>
          url.endsWith('/history')
            ? json([{ id: pending.id, originRequestId: 'r2' }])
            : undefined,
        { embedded },
      );
      expect(
        await screen.findByText(/Lần 3.*chờ có hiệu lực từ học kỳ 2710/),
      ).toBeVisible();
      expect(
        await screen.findByRole('link', { name: 'Xem đề xuất gốc' }),
      ).toHaveAttribute('href', '/change-requests/r2');
      expect(screen.queryByText('Học phần chưa có đề cương')).toBeNull();
    },
  );

  it.each([false, true])(
    'renders all 20 sections in order with the selected program matrix (embedded=%s)',
    async (embedded) => {
      const data = courseSyllabus();
      renderPage(
        {
          ...data,
          programsUsing: [
            {
              ...data.programsUsing[0],
              versionId: 'v1',
              curriculumItemId: 'i1',
              isElective: true,
            },
          ],
          draft: syllabus({
            clos: [clo('a', 1)],
            approvalSigners: { compiler: 'Nguyễn Văn A' },
            otherContent: '<p>Thảo luận nhóm</p>',
          }),
        },
        (url) => {
          if (url.endsWith('/curriculum-items/i1/clo-plo-matrix'))
            return json({ links: [{ cloId: 'a', ploId: 'p' }] });
          if (url.endsWith('/v1/course-plo-matrix'))
            return json({
              plos: [{ id: 'p', ploCode: 'PLO1' }],
              rows: [
                {
                  itemId: 'i1',
                  cells: [{ ploId: 'p', contributionLevel: 'IT' }],
                },
              ],
            });
        },
        { embedded },
      );
      await screen.findByText('Thông tin chung học phần');
      if (embedded)
        fireEvent.click(screen.getByText('Thông tin chung học phần'));
      await screen.findByText('Tự chọn');
      const numbers = Array.from(
        document.querySelectorAll('.ant-descriptions-item-label, section > h5'),
        (element) => Number(element.textContent?.match(/^(\d+)\./)?.[1]),
      ).filter(Number.isFinite);
      expect(numbers).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
      const matrix = screen.getByText(/^12\. /).closest('section')!;
      expect(await within(matrix).findByText('IT')).toBeInTheDocument();
      expect(within(matrix).getByText('✓')).toBeInTheDocument();
      expect(screen.getByText('Nguyễn Văn A')).toBeInTheDocument();
      expect(screen.getByText('Thảo luận nhóm')).toBeInTheDocument();
    },
  );

  it('shows compact inline empty states for missing section content without empty tables or illustrations', async () => {
    renderPage(
      courseSyllabus({
        draft: syllabus({
          objectives: '<p><br></p>',
          primaryReferences: '<p>&nbsp;</p>',
        }),
        programsUsing: [],
      }),
    );
    await screen.findByRole('heading', {
      name: '11. Chuẩn đầu ra của học phần (CLO)',
    });
    for (const [heading, message] of [
      ['10. Mục tiêu của học phần', 'Chưa có nội dung'],
      ['11. Chuẩn đầu ra của học phần (CLO)', 'Chưa có CLO'],
      [
        '14. Đánh giá học phần',
        'Chưa khai báo công thức điểm cho bản đề cương này.',
      ],
      ['15. Kế hoạch giảng dạy và học', 'Chưa có dòng nội dung theo tuần'],
      ['19. Cấp phê duyệt', 'Chưa có thông tin cấp phê duyệt'],
    ]) {
      const section = screen
        .getByRole('heading', { name: heading })
        .closest('section')!;
      expect(within(section).getByText(message)).toBeInTheDocument();
      expect(within(section).queryByRole('table')).not.toBeInTheDocument();
      expect(section.querySelector('svg')).toBeNull();
    }
    const references = screen
      .getByText('16.1. Sách, bài giảng, giáo trình chính')
      .closest('div')!;
    expect(
      within(references).getByText('Chưa có nội dung'),
    ).toBeInTheDocument();
  });

  it.each([
    { flags: [false, false], label: 'Bắt buộc' },
    { flags: [true, true], label: 'Tự chọn' },
    { flags: [true, false], label: 'Bắt buộc / Tự chọn (tùy CTĐT)' },
    { flags: [undefined], label: 'Chưa xác định loại học phần theo CTĐT.' },
  ])(
    'renders course relations and the course type: $label',
    async ({ flags, label }) => {
      const data = courseSyllabus();
      renderPage({
        ...data,
        course: {
          ...data.course,
          prerequisites: ['IT101'],
          priorCourses: ['IT102'],
          corequisites: [],
        },
        programsUsing: flags.map((isElective, index) => ({
          ...data.programsUsing[0],
          programId: `p${index}`,
          isElective,
        })),
      });
      expect(await screen.findByText('Tiên quyết: IT101')).toBeInTheDocument();
      expect(screen.getByText('Học trước: IT102')).toBeInTheDocument();
      expect(screen.getByText('Song hành: Không có')).toBeInTheDocument();
      expect(screen.getByText(label)).toBeInTheDocument();
    },
  );

  it('says there is no syllabus and offers creation to one who may write it (KB-036)', async () => {
    renderPage(courseSyllabus({ draft: null, canCreate: true }));
    expect(
      await screen.findByText('Học phần chưa có đề cương'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tạo đề cương' })).toBeEnabled();
  });

  it('creates the Draft and opens the editor', async () => {
    const fetchMock = renderPage(
      courseSyllabus({ draft: null, canCreate: true }),
      (_url, init) =>
        init?.method === 'POST'
          ? json(courseSyllabus({ canCreate: false }), 201)
          : undefined,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Tạo đề cương' }),
    );
    expect(await screen.findByText('Màn sửa')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) =>
          url === '/api/courses/c1/syllabus' && init?.method === 'POST',
      ),
    ).toBe(true);
  });

  it('shows no create button when the caller may not create', async () => {
    renderPage(
      courseSyllabus({ draft: null, canCreate: false, editPath: null }),
    );
    await screen.findByText('Học phần chưa có đề cương');
    expect(
      screen.queryByRole('button', { name: 'Tạo đề cương' }),
    ).not.toBeInTheDocument();
  });

  it('shows the published and the Draft revision as two tabs', async () => {
    renderPage(
      courseSyllabus({
        published: syllabus({
          id: 's0',
          status: 'PUBLISHED',
          publishedAt: '2026-09-01T00:00:00.000Z',
        }),
        draft: syllabus({ id: 's1', revisionNumber: 2 }),
        editPath: 'VIA_REQUEST',
      }),
    );
    expect(
      await screen.findByRole('tab', { name: 'Ban hành — bản 1' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Nháp — bản 2' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Tạo đề xuất' }).closest('a'),
    ).toHaveAttribute(
      'href',
      '/change-requests/new?type=SYLLABUS_CONTENT&targetType=COURSE&targetId=c1',
    );
  });

  it('offers a grading request, and no content request, to someone who may only propose grading changes', async () => {
    renderPage(
      courseSyllabus({ editPath: null, gradingEditPath: 'VIA_REQUEST' }),
    );
    expect(
      (
        await screen.findByRole('button', {
          name: 'Đề xuất sửa công thức điểm',
        })
      ).closest('a'),
    ).toHaveAttribute(
      'href',
      '/change-requests/new?type=GRADING_FORMULA&targetType=COURSE&targetId=c1',
    );
    expect(
      screen.queryByRole('button', { name: 'Tạo đề xuất' }),
    ).not.toBeInTheDocument();
  });

  it('sends a grading-only editor straight to the formula tab', async () => {
    renderPage(
      courseSyllabus({
        editPath: null,
        gradingEditPath: 'DIRECT',
        canEditGradingFormula: true,
      }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Sửa công thức điểm' }),
    );
    expect(await screen.findByText('Màn sửa')).toBeInTheDocument();
  });

  it('opens the requested working copy even when a published revision exists', async () => {
    renderPage(
      courseSyllabus({
        published: syllabus({ id: 's0', status: 'PUBLISHED' }),
        draft: syllabus({
          revisionNumber: null,
          sourceRequest: {
            id: 'r1',
            requestCode: 'DX-2026-0001',
            status: 'DRAFT',
          },
          otherContent: '<p>Chỉ có trong đề xuất</p>',
        }),
      }),
      undefined,
      { search: '?requestId=r1' },
    );
    expect(
      await screen.findByRole('tab', { selected: true }),
    ).toHaveTextContent('Bản nháp của đề xuất');
    expect(screen.getByText('Chỉ có trong đề xuất')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Ban hành — bản 1' }));
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent(
      'Ban hành — bản 1',
    );
  });

  it('offers a draft editor to a CLO-only editor without granting content editing', async () => {
    renderPage(courseSyllabus({ editPath: null, canEditClos: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa CLO' }));
    expect(await screen.findByText('Màn sửa')).toBeInTheDocument();
  });

  it('offers editing of the Draft by the direct path', async () => {
    renderPage(courseSyllabus());
    fireEvent.click(
      await screen.findByRole('button', { name: 'Sửa đề cương' }),
    );
    expect(await screen.findByText('Màn sửa')).toBeInTheDocument();
  });

  it('renders every section, a stored table and the attachment list', async () => {
    renderPage(
      courseSyllabus({
        draft: syllabus({
          courseDescription:
            '<p>Mô tả</p><table><tbody><tr><td>ô bảng</td></tr></tbody></table>',
          objectives: '<ul><li>Mục tiêu 1</li></ul>',
          weeklyContents: [
            {
              id: 'w1',
              weekLabel: 'Tuần 1',
              sortOrder: 1,
              content: '<p>Giới thiệu</p>',
              teachingActivities: '<p>Thuyết giảng</p>',
              assessmentRefs: null,
              cloIds: [],
            },
          ],
          attachments: [attachment()],
        }),
      }),
    );
    expect(await screen.findByText('ô bảng')).toBeInTheDocument();
    expect(screen.getAllByRole('table').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Mục tiêu 1')).toBeInTheDocument();
    expect(screen.getByText('Giới thiệu')).toBeInTheDocument();
    expect(screen.getByText('Thuyết giảng')).toBeInTheDocument();
    expect(screen.getByText('Đề cương ký.pdf')).toBeInTheDocument();
    expect(screen.getByText(/2,4 MB/)).toBeInTheDocument();
    expect(screen.getByText(/Giảng viên A/)).toBeInTheDocument();
    expect(screen.getAllByText('Chưa có nội dung').length).toBeGreaterThan(0);
  });

  it('renders the stored HTML verbatim; the server is what removes scripts', async () => {
    renderPage(
      courseSyllabus({
        draft: syllabus({ courseDescription: '<p>an toàn</p>' }),
      }),
    );
    const text = await screen.findByText('an toàn');
    expect(text.tagName).toBe('P');
  });

  it('shows only the Vietnamese name and description even when English data exists', async () => {
    renderPage(
      courseSyllabus({
        course: {
          ...courseSyllabus().course,
          englishName: 'Introduction to Programming',
        },
        draft: syllabus({
          courseDescription: '<p>Mô tả tiếng Việt</p>',
          englishDescription: '<p>English description</p>',
        }),
      }),
    );
    await screen.findByText('Mô tả tiếng Việt');
    expect(screen.queryByText('English description')).not.toBeInTheDocument();
    expect(screen.queryByText('English')).not.toBeInTheDocument();
    expect(screen.queryByText('Tiếng Việt')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /IT001 — Nhập môn lập trình/,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Chưa dịch')).not.toBeInTheDocument();
  });

  it('shows Vietnamese CLO descriptions with no translation tags', async () => {
    renderPage(
      courseSyllabus({
        draft: syllabus({
          clos: [
            clo('a', 1, {
              description: 'Giải thích được',
              englishDescription: 'Explain',
            }),
            clo('b', 2, { description: 'Áp dụng được' }),
          ],
        }),
      }),
    );
    expect(await screen.findByText('Giải thích được')).toBeInTheDocument();
    expect(screen.queryByText('Explain')).not.toBeInTheDocument();
    expect(screen.getByText('Áp dụng được')).toBeInTheDocument();
    expect(screen.queryByText('Chưa dịch')).not.toBeInTheDocument();
  });

  it('shows Vietnamese without translation tags when English is empty', async () => {
    renderPage(courseSyllabus());
    await screen.findByText('Mô tả tiếng Việt');
    expect(screen.queryByText('English')).not.toBeInTheDocument();
    expect(screen.queryByText('Chưa dịch')).not.toBeInTheDocument();
    expect(screen.getByText('Mô tả tiếng Việt')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /IT001 — Nhập môn lập trình/ }),
    ).toBeInTheDocument();
  });

  it('shows revision history tab and opens historical revision details in a drawer', async () => {
    renderPage(
      courseSyllabus({
        published: syllabus({
          id: 's2',
          revisionNumber: 2,
          status: 'PUBLISHED',
          publishedAt: '2026-09-01T00:00:00.000Z',
          effectiveSemester: {
            id: 'sem2',
            semesterCode: '2026-2027-1',
            academicYear: '2026-2027',
            termInYear: 1,
            startDate: '2026-09-01',
            startDateEstimated: false,
          },
          documentNumber: 'QĐ-202/ĐHBK',
          signedDate: '2026-08-20',
        }),
        draft: null,
      }),
      (url) => {
        if (url === '/api/courses/c1/syllabi/history')
          return json([
            {
              id: 's2',
              revisionNumber: 2,
              status: 'PUBLISHED',
              effectiveSemester: {
                id: 'sem2',
                semesterCode: '2026-2027-1',
                academicYear: '2026-2027',
                termInYear: 1,
                startDate: '2026-09-01',
                startDateEstimated: false,
              },
              documentNumber: 'QĐ-202/ĐHBK',
              signedDate: '2026-08-20',
              publishedAt: '2026-09-01T00:00:00.000Z',
              originRequestId: 'r2',
              attachmentCount: 1,
            },
            {
              id: 's1',
              revisionNumber: 1,
              status: 'HISTORICAL',
              effectiveSemester: null,
              documentNumber: 'QĐ-100/ĐHBK',
              signedDate: '2025-08-15',
              publishedAt: '2025-09-01T00:00:00.000Z',
              originRequestId: null,
              attachmentCount: 0,
            },
          ]);
        if (url === '/api/courses/c1/syllabi/s1')
          return json(
            syllabus({
              id: 's1',
              revisionNumber: 1,
              status: 'HISTORICAL',
              courseDescription: '<p>Nội dung phiên bản cũ</p>',
              documentNumber: 'QĐ-100/ĐHBK',
              signedDate: '2025-08-15',
              publishedAt: '2025-09-01T00:00:00.000Z',
            }),
          );
        return undefined;
      },
    );
    expect(await screen.findByText(/QĐ-202\/ĐHBK/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Lịch sử phiên bản' }));
    expect(await screen.findByText('QĐ-100/ĐHBK')).toBeInTheDocument();
    const oldRow = screen.getByText('QĐ-100/ĐHBK').closest('tr')!;
    fireEvent.click(
      within(oldRow).getByRole('button', { name: 'Xem chi tiết' }),
    );
    expect(
      await screen.findByText('Nội dung phiên bản cũ'),
    ).toBeInTheDocument();
    const drawer = within(screen.getByRole('dialog'));
    expect(drawer.getByText('1. Mã học phần')).toBeInTheDocument();
    expect(
      drawer.getByText('6. Điều kiện tham gia học phần'),
    ).toBeInTheDocument();
    expect(drawer.getByText('8. Thuộc khối kiến thức')).toBeInTheDocument();
    expect(
      drawer.getByRole('combobox', {
        name: 'Chương trình đào tạo cho ma trận CLO–PLO',
      }),
    ).toBeInTheDocument();
  });

  it('answers with a result when the course is missing', async () => {
    renderPage(json({ code: 'COURSE_NOT_FOUND', message: 'x' }, 404));
    expect(
      await screen.findByText('Không tìm thấy học phần'),
    ).toBeInTheDocument();
  });

  it('renders 2026 template timeAllocation, section 8 order, CLO table and weekly CLO last column', async () => {
    renderPage(
      courseSyllabus({
        course: {
          ...courseSyllabus().course,
          knowledgeBlockName: 'Kiến thức cơ sở ngành',
        },
        draft: syllabus({
          timeAllocation: {
            theory: '2.0 TC (30 tiết)',
            practice: '15',
            selfStudy: '60 tiết',
          },
          teachingMethods: '<p>   </p>',
          clos: [
            clo('a', 1, {
              description: 'Phân tích thuật toán',
              knowledgeLevel: 'a2 Hiểu',
              skillLevel: 'b2 Vận dụng',
              autonomyLevel: 'c4 Tổ chức',
              piIndicators: 'PI 1.1',
            }),
          ],
          weeklyContents: [
            {
              id: 'w1',
              weekLabel: 'Tuần 1',
              sortOrder: 1,
              content: '<p>Bài 1</p>',
              teachingActivities: '<p>Giảng</p>',
              assessmentRefs: 'A1.1',
              cloIds: ['a'],
            },
          ],
        }),
      }),
    );

    expect(
      await screen.findByText('Lý thuyết: 2.0 TC (30 tiết)'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Thực hành/Thí nghiệm: 15 tiết'),
    ).toBeInTheDocument();
    expect(screen.getByText('Tự học: 60 tiết')).toBeInTheDocument();
    expect(screen.queryByText(/Phương pháp giảng dạy/)).not.toBeInTheDocument();

    const descLabels = Array.from(
      document.querySelectorAll('.ant-descriptions-item-label'),
    ).map((el) => el.textContent);
    expect(descLabels.filter((label) => /^[678]\./.test(label ?? ''))).toEqual([
      '6. Điều kiện tham gia học phần',
      '7. Loại học phần',
      '8. Thuộc khối kiến thức',
    ]);

    expect(
      screen.getAllByText('Sau khi kết thúc học phần sinh viên có khả năng:')
        .length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText('Kiến thức (2)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Kỹ năng (3)').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('Mức tự chủ và trách nhiệm (4)').length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText('Chỉ số PI (thuộc PLO) (5)').length,
    ).toBeGreaterThan(0);

    const weeklyTable = screen
      .getAllByText('Tuần/ Buổi (... tiết)')[0]!
      .closest('table')!;
    const weeklyHeaders = Array.from(weeklyTable.querySelectorAll('th')).map(
      (th) => th.textContent,
    );
    expect(weeklyHeaders).toEqual([
      'Tuần/ Buổi (... tiết)',
      'Nội dung chi tiết',
      'Hoạt động dạy và học',
      'Bài đánh giá',
      'CĐR học phần',
    ]);
  });
});
