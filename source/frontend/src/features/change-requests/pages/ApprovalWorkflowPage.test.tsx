import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApprovalWorkflowPage } from './ApprovalWorkflowPage';

function renderWorkflowPage(permissions: string[] = ['changeRequest.view']) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            id: 'u1',
            username: 'gv1',
            userCode: 'GV001',
            fullName: 'Giảng viên A',
            email: null,
            mustChangePassword: false,
            orgUnit: null,
            roles: [],
            permissions,
          }),
          { status: 200 },
        ),
      ),
    ),
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(
    [{ path: '/approval-workflow', element: <ApprovalWorkflowPage /> }],
    { initialEntries: ['/approval-workflow'] },
  );
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('ApprovalWorkflowPage', () => {
  it('renders the 4-level course workflow by default and updates inspector on node click', async () => {
    renderWorkflowPage(['changeRequest.view', 'changeRequest.create']);
    expect(
      await screen.findByText('Quy trình đề xuất và phê duyệt'),
    ).toBeInTheDocument();

    const directorNode = screen.getByRole('button', {
      name: /Giám đốc CTĐT \(Song song\)/,
    });
    fireEvent.click(directorNode);

    expect(directorNode).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByText(/Ngoại lệ của từng học phần được ưu tiên/),
    ).toHaveTextContent(
      'Nếu chưa có cấu hình, học phần vẫn cần Giám đốc CTĐT duyệt',
    );
    expect(
      screen.getByText('Giám đốc Chương trình đào tạo'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', {
        name: 'Cấu hình Cấp 2 theo khối kiến thức',
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: /Tạo đề xuất mới/ }).length,
    ).toBeGreaterThan(0);
  });

  it('switches to 2-level program workflow and special cases', async () => {
    renderWorkflowPage(['changeRequest.view']);
    await screen.findByText('Quy trình đề xuất và phê duyệt');

    fireEvent.click(screen.getByText('CTĐT & Khung chương trình (2 cấp)'));
    expect(
      screen.getByRole('button', { name: /Giám đốc CTĐT \(Khởi tạo\)/ }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText('Trường hợp đặc biệt & Cơ chế bảo vệ'));
    const atomicBtn = screen.getByRole('button', {
      name: /Cập nhật đồng bộ/,
    });
    fireEvent.click(atomicBtn);
    expect(
      screen.getByText(/tuyệt đối không cập nhật nửa vời/),
    ).toBeInTheDocument();
  });
});
