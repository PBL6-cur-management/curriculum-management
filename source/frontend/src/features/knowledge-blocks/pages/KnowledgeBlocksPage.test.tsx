import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { App } from 'antd';
import { afterEach, expect, it, vi } from 'vitest';
import { KnowledgeBlocksPage } from './KnowledgeBlocksPage';

afterEach(() => vi.unstubAllGlobals());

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
