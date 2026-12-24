import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App } from 'antd';
import type { ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  ChangeRequestStatistics,
  CreditDistribution,
  ProgramComparison,
} from '../api/reports';
import ChangeRequestStatisticsPage from './ChangeRequestStatisticsPage';
import CreditDistributionPage from './CreditDistributionPage';
import ProgramComparisonPage from './ProgramComparisonPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const PROGRAMS = ['A', 'B', 'C'].map((code) => ({
  id: `p${code}`,
  programCode: `CT${code}`,
  programName: `Chương trình ${code}`,
  degreeLevel: 'UNDERGRADUATE',
  status: 'ACTIVE',
  faculty: { id: 'f', unitCode: 'CNTT', unitName: 'Khoa CNTT' },
  currentVersion: {
    id: `v${code}`,
    versionNumber: code === 'C' ? null : '1.0',
    status: code === 'C' ? 'DRAFT' : 'ACTIVE',
  },
  directors: [],
}));

const ref = (code: string) => ({
  id: `v${code}`,
  programCode: `CT${code}`,
  programName: `Chương trình ${code}`,
  versionNumber: '1.0',
  decisionNumber: null,
  status: 'ACTIVE' as const,
  totalCredits: '130',
});

type Answer = (url: string) => Response | undefined;

function stub(answer: Answer) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      const url = String(input).replace(/^.*\/api/, '/api');
      calls.push(url);
      const path = url.split('?')[0];
      if (path === '/api/programs')
        return json({
          items: PROGRAMS,
          total: PROGRAMS.length,
          page: 1,
          pageSize: 100,
        });
      const detail = /^\/api\/programs\/(p\w)$/.exec(path);
      if (detail) {
        const program = PROGRAMS.find((item) => item.id === detail[1])!;
        const history =
          program.id === 'pA'
            ? [
                {
                  id: 'vA-5',
                  versionNumber: '5.0',
                  status: 'HISTORICAL',
                  decisionNumber: null,
                },
                {
                  id: 'vA-6',
                  versionNumber: '6.0',
                  status: 'ACTIVE',
                  decisionNumber: null,
                },
                {
                  id: 'vA-4',
                  versionNumber: '4.0',
                  status: 'HISTORICAL',
                  decisionNumber: null,
                },
              ]
            : program.id === 'pB'
              ? [program.currentVersion]
              : [];
        return json({
          ...program,
          versions: [
            ...history,
            { id: 'vDraft', versionNumber: null, status: 'DRAFT' },
          ],
          releasedVersions: history,
        });
      }
      return answer(url) ?? json({});
    }),
  );
  return calls;
}

function renderPage(page: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter([{ path: '/', element: page }]);
  render(
    <QueryClientProvider client={queryClient}>
      <App>
        <RouterProvider router={router} />
      </App>
    </QueryClientProvider>,
  );
}

async function pickOption(label: string, optionTitle: string) {
  fireEvent.mouseDown(screen.getByLabelText(label));
  const options = await screen.findAllByTitle(optionTitle);
  fireEvent.click(options[options.length - 1]!);
}

afterEach(() => vi.unstubAllGlobals());

describe('ProgramComparisonPage (MH-60)', () => {
  it('defaults to the two newest released versions of one program and prevents duplicate picks', async () => {
    const result: ProgramComparison = {
      left: { ...ref('A'), id: 'vA-6', versionNumber: '6.0' },
      right: {
        ...ref('A'),
        id: 'vA-5',
        versionNumber: '5.0',
        status: 'HISTORICAL',
      },
      summary: {
        sharedCount: 1,
        equivalentCount: 0,
        leftOnlyCount: 0,
        rightOnlyCount: 0,
        sharedCreditsLeft: '3',
        sharedCreditsRight: '3',
      },
      shared: [
        {
          trackCode: null,
          courseCode: 'HP1',
          courseName: 'Lập trình',
          left: {
            plannedSemester: 1,
            credits: '3',
            isElective: false,
            blockSymbol: null,
          },
          right: {
            plannedSemester: 2,
            credits: '3',
            isElective: false,
            blockSymbol: null,
          },
          differences: ['SEMESTER'],
        },
      ],
      equivalent: [],
      leftOnly: [],
      rightOnly: [],
    };
    const calls = stub((url) =>
      url.startsWith('/api/reports/program-comparison')
        ? json(result)
        : undefined,
    );
    renderPage(<ProgramComparisonPage />);
    expect(
      screen.getByText('Chọn chương trình đào tạo để so sánh phiên bản.'),
    ).toBeInTheDocument();
    await pickOption('Chương trình đào tạo', 'CTA — Chương trình A');
    expect(await screen.findByText('Lập trình')).toBeInTheDocument();
    expect(screen.getByText('Học kỳ')).toBeInTheDocument();
    expect(
      calls.some((url) =>
        url.includes('leftVersionId=vA-6&rightVersionId=vA-5'),
      ),
    ).toBe(true);
    expect(
      screen.getByRole('columnheader', { name: 'Phiên bản 6.0' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('columnheader', { name: 'Phiên bản 5.0' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Chỉ có ở PB 5.0 (0)' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Xuất Excel' }),
    ).not.toBeInTheDocument();

    for (const [label, other] of [
      ['Phiên bản A', 'PB 5.0'],
      ['Phiên bản B', 'PB 6.0'],
    ]) {
      const select = screen.getByRole('combobox', { name: label });
      fireEvent.mouseDown(select);
      const list = within(
        document.getElementById(select.getAttribute('aria-controls')!)!,
      );
      expect(await list.findByRole('option', { name: other })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(
        list.queryByRole('option', { name: /Nháp/ }),
      ).not.toBeInTheDocument();
      if (label === 'Phiên bản B') {
        fireEvent.click(list.getByRole('option', { name: 'PB 4.0' }));
      }
    }
    await waitFor(() =>
      expect(
        calls.some((url) =>
          url.includes('leftVersionId=vA-6&rightVersionId=vA-4'),
        ),
      ).toBe(true),
    );
  });

  it('resets the version pair and explains when the new program has only one release', async () => {
    const calls = stub(() => undefined);
    renderPage(<ProgramComparisonPage />);
    await pickOption('Chương trình đào tạo', 'CTB — Chương trình B');
    expect(
      await screen.findByText(
        'Chương trình này hiện chỉ có 1 phiên bản đã ban hành, chưa thể so sánh.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Phiên bản B' }),
    ).toBeDisabled();
    expect(
      calls.some((url) => url.includes('/api/reports/program-comparison')),
    ).toBe(false);
  });
});

describe('CreditDistributionPage (MH-61)', () => {
  it.each([
    { partial: true, required: '122' },
    { partial: true, required: '132' },
    { partial: false, required: '128' },
  ])(
    'labels the $required credit total when partial is $partial',
    async ({ partial, required }) => {
      const result: CreditDistribution = {
        version: ref('A'),
        totals: {
          allRows: '152',
          compulsory: '122',
          electiveOffered: '30',
          required,
          declaredTotal: '130',
          declaredCompulsory: '122',
          declaredElective: '8',
          requiredIsPartial: partial,
        },
        byBlock: [
          {
            key: '',
            label: 'Chưa gán khối kiến thức',
            compulsory: '122',
            elective: '30',
            total: '152',
            courseCount: 50,
          },
        ],
        bySemester: [],
        byCourseType: [],
        electiveGroups: [
          {
            groupCode: 'TC1',
            groupName: 'Nhóm tự chọn 1',
            minCredits: partial ? null : '6',
            minCourses: partial ? 2 : null,
            offeredCredits: '30',
          },
        ],
      };
      stub((url) =>
        url.startsWith('/api/reports/credit-distribution')
          ? json(result)
          : undefined,
      );
      renderPage(<CreditDistributionPage />);
      await pickOption('Chương trình: chương trình', 'CTA — Chương trình A');
      expect(
        await screen.findByText(
          partial
            ? 'Tổng yêu cầu mới tính được một phần theo tín chỉ'
            : 'Số tín chỉ yêu cầu chưa khớp tổng công bố',
        ),
      ).toBeInTheDocument();
      expect(screen.getByText('Chưa gán khối kiến thức')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Xuất Excel' }),
      ).not.toBeInTheDocument();
      if (partial) {
        expect(
          screen.getByText(/Nhóm tự chọn theo số học phần/),
        ).toBeInTheDocument();
        expect(
          screen.getByRole('columnheader', { name: 'Tối thiểu số HP' }),
        ).toBeInTheDocument();
        expect(screen.getByRole('cell', { name: /^2$/ })).toBeInTheDocument();
        expect(
          screen.queryByText('Số tín chỉ yêu cầu chưa khớp tổng công bố'),
        ).not.toBeInTheDocument();
        if (required === '132')
          expect(
            screen.getByText(/đã vượt tổng công bố 130 TC/),
          ).toBeInTheDocument();
      }
    },
  );
});

describe('ChangeRequestStatisticsPage (MH-44)', () => {
  it('shows counts and per-level timing', async () => {
    const result: ChangeRequestStatistics = {
      total: 3,
      byStatus: [
        { key: 'EFFECTIVE', count: 2 },
        { key: 'REJECTED', count: 1 },
      ],
      byType: [{ key: 'CURRICULUM', count: 3 }],
      byOrigin: [{ key: 'FACULTY', count: 3 }],
      levels: [
        { approvalLevel: 1, visitCount: 3, averageHours: 5.5 },
        { approvalLevel: 2, visitCount: 2, averageHours: 12 },
        { approvalLevel: 3, visitCount: 1, averageHours: 8 },
        { approvalLevel: 4, visitCount: 0, averageHours: null },
      ],
      scoped: true,
    };
    stub((url) =>
      url.startsWith('/api/reports/change-request-statistics')
        ? json(result)
        : undefined,
    );
    renderPage(<ChangeRequestStatisticsPage />);
    expect(await screen.findByText('5.5')).toBeInTheDocument();
    expect(screen.getByText('Ban lãnh đạo khoa')).toBeInTheDocument();
    expect(
      screen.getByText('Phòng Đào tạo và Bảo đảm chất lượng'),
    ).toBeInTheDocument();
    expect(screen.getByText('Chưa có lượt')).toBeInTheDocument();
    expect(
      screen.getByText('Chỉ tính các đề xuất trong phạm vi được giao.'),
    ).toBeInTheDocument();
  });
});
