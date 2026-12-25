import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import { afterEach, expect, it, vi } from 'vitest';
import { COURSE_QUERY_KEYS } from '../../courses/hooks/useCourses';
import { KnowledgeBlocksPage } from './KnowledgeBlocksPage';

afterEach(() => vi.unstubAllGlobals());

it('applies a course exemption then clears it back to the default for an unassigned course', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });
  const detail = COURSE_QUERY_KEYS.detail('c1');
  client.setQueryData(detail, {
    id: 'c1',
    requiresDirectorApprovalOverride: null,
  });
  const writes: unknown[] = [];
  let override: boolean | null = null;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url === '/api/knowledge-blocks') return Response.json([]);
    if (init?.method === 'PATCH') {
      const body = JSON.parse(String(init.body));
      writes.push({ url, body });
      override = body.requiresDirectorApprovalOverride;
    }
    const row = {
      id: 'c1',
      courseCode: 'IT001',
      courseName: 'Lập trình',
      credits: '2.5',
      knowledgeBlockId: null,
      knowledgeBlockName: null,
      blockDefaultRequiresDirector: true,
      courseOverride: override,
      effectiveRequiresDirector: override ?? true,
    };
    return Response.json(init?.method === 'PATCH' ? row : [row]);
  });
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <KnowledgeBlocksPage />
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(
    screen.getByRole('tab', { name: 'Cấu hình ngoại lệ theo Học phần' }),
  );
  const select = await screen.findByRole('combobox', {
    name: 'Quy định Giám đốc CTĐT duyệt cho IT001',
  });
  expect(screen.getByText('Mặc định (Giám đốc CTĐT duyệt)')).toBeVisible();
  fireEvent.mouseDown(select);
  fireEvent.click(
    await screen.findByText('Không qua Giám đốc CTĐT', {
      selector: '.ant-select-item-option-content',
    }),
  );
  expect(
    await screen.findByText('Không qua Giám đốc CTĐT', {
      selector: '.ant-tag',
    }),
  ).toBeVisible();
  expect(client.getQueryState(detail)?.isInvalidated).toBe(true);
  await waitFor(() => expect(select).toBeEnabled());
  fireEvent.mouseDown(select);
  fireEvent.click(
    await screen.findByText('Mặc định (Giám đốc CTĐT duyệt)', {
      selector: '.ant-select-item-option-content',
    }),
  );
  expect(
    await screen.findByText('Giám đốc CTĐT duyệt', { selector: '.ant-tag' }),
  ).toBeVisible();
  const url = '/api/knowledge-blocks/director-routing/courses/c1';
  expect(writes).toEqual([
    { url, body: { requiresDirectorApprovalOverride: false } },
    { url, body: { requiresDirectorApprovalOverride: null } },
  ]);
});

it('displays a four-digit course count with Vietnamese grouping', async () => {
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json(
      url === '/api/knowledge-blocks'
        ? [
            {
              id: 'b1',
              blockCode: 'CSN',
              blockName: 'Cơ sở ngành',
              courseCount: 1137,
              requiresDirectorApproval: true,
            },
          ]
        : [],
    ),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App>
        <KnowledgeBlocksPage />
      </App>
    </QueryClientProvider>,
  );
  expect(await screen.findByRole('cell', { name: '1.137' })).toHaveClass(
    'tabular',
  );
});
