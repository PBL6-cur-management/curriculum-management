import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import type { CourseUsage } from '../api/syllabi';
import { clo, syllabus } from '../testFixtures';
import { SyllabusCloPloMatrixSection } from './SyllabusCloPloMatrixSection';

vi.mock('../../../shared/auth/useCan', () => ({
  useCan: () => true,
}));

afterEach(() => vi.unstubAllGlobals());
const program: CourseUsage = {
  programId: 'p1',
  programCode: 'CNTT',
  programName: 'Công nghệ thông tin',
  versionId: 'v1',
  curriculumItemId: 'i1',
  versionLabel: '1.0',
  plannedSemester: 1,
};

function renderMatrix(
  programsUsing: CourseUsage[],
  options: {
    error?: boolean;
    failItemOnce?: boolean;
    empty?: boolean;
    fallback?: boolean;
    pinnedCloId?: string;
    weight?: string;
    contributionLevel?: string | null;
  } = {},
) {
  let failItem = options.failItemOnce;
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    if (failItem && String(input).includes('/curriculum-items/')) {
      failItem = false;
      return Promise.resolve(new Response('{}', { status: 503 }));
    }
    return Promise.resolve(
      new Response(
        JSON.stringify(
          options.error
            ? { message: 'Forbidden' }
            : String(input).includes('/curriculum-items/')
              ? {
                  clos: options.fallback
                    ? undefined
                    : [clo(options.pinnedCloId ?? 'clo1', 9)],
                  links: [
                    { cloId: options.pinnedCloId ?? 'clo1', ploId: 'plo1' },
                  ],
                }
              : {
                  plos: options.empty
                    ? []
                    : [
                        {
                          id: 'plo1',
                          ploCode: 'PLO1',
                          description: 'Kiến thức',
                        },
                        { id: 'plo2', ploCode: 'PLO2', description: 'Kỹ năng' },
                      ],
                  rows: [
                    {
                      itemId: 'i1',
                      cells: [
                        {
                          ploId: 'plo1',
                          weight: options.weight ?? '0.6',
                          contributionLevel: options.contributionLevel,
                        },
                      ],
                    },
                  ],
                },
        ),
        { status: options.error ? 403 : 200 },
      ),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <SyllabusCloPloMatrixSection
          syllabus={syllabus({ clos: [clo('clo1', 1)] })}
          programsUsing={programsUsing}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return fetchMock;
}

it('renders an empty note without fetching when no program uses the course', () => {
  const fetchMock = renderMatrix([]);
  expect(
    screen.getByText(
      'Học phần chưa gắn vào chương trình đào tạo nào có ma trận CLO–PLO.',
    ),
  ).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('shows contribution checks, deduplicates items, and switches the selected matrix', async () => {
  const fetchMock = renderMatrix([
    program,
    program,
    {
      ...program,
      versionId: 'v2',
      curriculumItemId: 'i2',
      versionLabel: '2.0',
    },
  ]);
  const courseRow = (await screen.findByText('Đóng góp của Học phần')).closest(
    'tr',
  )!;
  expect(within(courseRow).getByText('✓')).toBeInTheDocument();
  expect(within(courseRow).queryByText('0.6')).not.toBeInTheDocument();
  expect(within(courseRow).getByText('—')).toBeInTheDocument();
  const cloRow = screen.getByText('CLO1').closest('tr')!;
  expect(within(cloRow).getByText('✓')).toBeInTheDocument();
  expect(within(cloRow).getByText('—')).toBeInTheDocument();
  expect(screen.getByRole('link')).toHaveAttribute(
    'href',
    '/programs/p1/versions/v1/clo-plo-matrix',
  );
  fireEvent.mouseDown(screen.getByRole('combobox'));
  expect(
    screen.getAllByText('CNTT — Công nghệ thông tin (1.0)', {
      selector: '.ant-select-item-option-content',
    }),
  ).toHaveLength(1);
  fireEvent.click(
    screen.getByText('CNTT — Công nghệ thông tin (2.0)', {
      selector: '.ant-select-item-option-content',
    }),
  );
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/curriculum-items/i2/clo-plo-matrix',
      expect.objectContaining({ method: 'GET' }),
    ),
  );
  expect(screen.getByRole('link')).toHaveAttribute(
    'href',
    '/programs/p1/versions/v2/clo-plo-matrix',
  );
});

it.each(['I', 'T', 'U', 'ITU', 'IT', 'IU', 'TU'])(
  'shows the contribution level %s instead of a legacy weight',
  async (contributionLevel) => {
    renderMatrix([program], { contributionLevel, weight: '1' });
    const row = (await screen.findByText('Đóng góp của Học phần')).closest(
      'tr',
    )!;
    expect(within(row).getByText(contributionLevel)).toBeInTheDocument();
    expect(within(row).queryByText('1')).not.toBeInTheDocument();
  },
);

it.each([undefined, null, '', ' '])(
  'uses a check for an empty level (%s)',
  async (contributionLevel) => {
    renderMatrix([program], { contributionLevel, weight: '1' });
    const row = (await screen.findByText('Đóng góp của Học phần')).closest(
      'tr',
    )!;
    expect(within(row).getByText('✓')).toBeInTheDocument();
    expect(within(row).queryByText('1')).not.toBeInTheDocument();
  },
);

it('keeps alternative curriculum items in the same version selectable', async () => {
  const fetchMock = renderMatrix([
    program,
    program,
    { ...program, curriculumItemId: 'i2', plannedSemester: 4 },
  ]);
  await screen.findByText('Đóng góp của Học phần');
  expect(screen.getByText('Chương trình đào tạo (2):')).toBeInTheDocument();
  fireEvent.mouseDown(screen.getByRole('combobox'));
  const options = screen.getAllByText('CNTT — Công nghệ thông tin (1.0)', {
    selector: '.ant-select-item-option-content',
  });
  expect(options).toHaveLength(2);
  expect(options[0]).toHaveTextContent('Học kỳ 1 · Dòng 1');
  expect(options[1]).toHaveTextContent('Học kỳ 4 · Dòng 2');
  fireEvent.click(options[1]);
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/curriculum-items/i2/clo-plo-matrix',
      expect.objectContaining({ method: 'GET' }),
    ),
  );
});

it('keeps the displayed revision CLOs and does not reuse links by CLO code', async () => {
  renderMatrix([program], { pinnedCloId: 'old-clo' });
  const row = (await screen.findByText('CLO1')).closest('tr')!;
  expect(screen.queryByText('CLO9')).not.toBeInTheDocument();
  expect(within(row).queryByText('✓')).not.toBeInTheDocument();
  expect(within(row).getAllByText('—')).toHaveLength(2);
  expect(
    screen.getByText(
      'Chưa có liên kết CLO–PLO khớp với phiên bản đề cương đang xem.',
    ),
  ).toBeInTheDocument();
});

it('falls back to the syllabus CLOs when the matrix omits them', async () => {
  renderMatrix([program], { fallback: true });
  expect(await screen.findByText('CLO1')).toBeInTheDocument();
});

it('retries only the failed matrix request after a temporary server error', async () => {
  const fetchMock = renderMatrix([program], { failItemOnce: true });
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByText('Đóng góp của Học phần')).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(fetchMock).toHaveBeenLastCalledWith(
    '/api/curriculum-items/i1/clo-plo-matrix',
    expect.objectContaining({ method: 'GET' }),
  );
});

it('shows an info note for a forbidden matrix without retrying', async () => {
  const fetchMock = renderMatrix([program], { error: true });
  expect(
    await screen.findByText(
      'Không có quyền xem chi tiết ma trận của CTĐT này hoặc chưa cấu hình PLO.',
    ),
  ).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('handles old responses without matrix identifiers without fetching', () => {
  const fetchMock = renderMatrix([
    { ...program, versionId: undefined, curriculumItemId: undefined },
  ]);
  expect(
    screen.getByText(
      'Không có quyền xem chi tiết ma trận của CTĐT này hoặc chưa cấu hình PLO.',
    ),
  ).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('shows a specific empty state for programs without PLOs', async () => {
  renderMatrix([program], { empty: true });
  expect(
    await screen.findByText('CTĐT này chưa khai báo danh sách PLO.'),
  ).toBeInTheDocument();
});
