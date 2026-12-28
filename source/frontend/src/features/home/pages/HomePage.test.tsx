import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { meQueryKey } from '../../../shared/auth/me';
import { HomePage } from './HomePage';

afterEach(() => vi.unstubAllGlobals());

function renderHome(options: {
  fullName?: string;
  permissions: string[];
  canApprove?: boolean;
  isPublicDemo?: boolean;
  activeRoleCode?: string;
  roles?: { roleCode: string; roleName: string }[];
  availableRoles?: { roleCode: string; roleName: string }[];
}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30000 } },
  });
  client.setQueryData(meQueryKey, {
    fullName: options.fullName ?? 'Nguyễn Văn A',
    permissions: options.permissions,
    roles: options.roles ?? [],
    availableRoles: options.availableRoles ?? [],
    activeRoleCode: options.activeRoleCode ?? null,
    canApprove: options.canApprove ?? false,
    isPublicDemo: options.isPublicDemo ?? false,
  });
  const api = vi.fn();
  vi.stubGlobal('fetch', api);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return api;
}

it('renders greeting and 4-column shortcuts without extra dashboard requests', () => {
  const api = renderHome({
    fullName: 'Tài khoản demo',
    permissions: [
      'program.view',
      'course.view',
      'semester.manage',
      'changeRequest.view',
      'delegation.manage',
      'report.benchmark',
      'changeRequest.statistics',
      'orgUnit.manage',
      'subjectGroup.view',
      'permission.view',
    ],
    canApprove: true,
    isPublicDemo: true,
    activeRoleCode: 'R1',
    availableRoles: [{ roleCode: 'R1', roleName: 'Phòng Đào tạo & BĐCL' }],
  });

  expect(
    screen.getByRole('heading', { level: 1, name: 'Xin chào, Tài khoản demo' }),
  ).toBeVisible();
  expect(screen.getByText('Phòng Đào tạo & BĐCL')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Chờ tôi duyệt' })).toHaveAttribute(
    'href',
    '/approval-queue',
  );
  expect(
    screen.getByRole('link', { name: 'Danh sách chương trình' }),
  ).toHaveAttribute('href', '/programs');
  expect(screen.getByRole('link', { name: 'Phân bổ tín chỉ' })).toHaveAttribute(
    'href',
    '/reports/credit-distribution',
  );
  expect(screen.getByRole('link', { name: 'Khối kiến thức' })).toHaveAttribute(
    'href',
    '/knowledge-blocks',
  );
  expect(
    screen.queryByText(
      /Việc cần làm hôm nay|Quy trình mở học kỳ|Dữ liệu & Tích hợp|Đơn vị/,
    ),
  ).toBeNull();
  expect(api).not.toHaveBeenCalled();
});

it('hides restricted shortcuts and approval queue for non-approving lecturer', () => {
  const api = renderHome({
    permissions: [
      'changeRequest.view',
      'program.view',
      'integrationClient.manage',
    ],
    canApprove: false,
  });

  expect(
    screen.getByRole('link', { name: 'Đề xuất thay đổi' }),
  ).toHaveAttribute('href', '/change-requests');
  expect(
    screen.getByRole('link', { name: 'Danh sách chương trình' }),
  ).toHaveAttribute('href', '/programs');
  expect(
    screen.queryByText(/Chờ tôi duyệt|Dữ liệu & Tích hợp|Quản trị|Báo cáo/),
  ).toBeNull();
  expect(api).not.toHaveBeenCalled();
});
