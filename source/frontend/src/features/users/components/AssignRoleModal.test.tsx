import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from 'antd';
import dayjs from 'dayjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AssignRoleModal } from './AssignRoleModal';

const mutateAsync = vi.hoisted(() => vi.fn());
vi.mock('../hooks/useRoleAssignments', () => ({
  useRoles: () => ({
    data: [
      {
        id: 'r1',
        roleCode: 'R1',
        roleName: 'Phòng Đào tạo',
        isSystemRole: true,
        assignable: false,
      },
      {
        id: 'r2',
        roleCode: 'R2',
        roleName: 'Ban lãnh đạo khoa',
        isSystemRole: true,
        assignable: false,
      },
      {
        id: 'r5',
        roleCode: 'R5',
        roleName: 'Giảng viên',
        isSystemRole: true,
        assignable: true,
      },
      {
        id: 'cvht',
        roleCode: 'CVHT',
        roleName: 'Cố vấn học tập',
        isSystemRole: false,
        assignable: true,
      },
    ],
  }),
  useAssignRole: () => ({ mutateAsync, isPending: false }),
}));
vi.mock('../../../shared/org-units/OrgUnitSelect', () => ({
  OrgUnitSelect: () => <select aria-label="Đơn vị" />,
}));

describe('AssignRoleModal', () => {
  beforeEach(() => {
    mutateAsync.mockReset();
    mutateAsync.mockResolvedValue({});
  });
  it('offers only R5 and custom roles, hiding R1 and R2 and the info alert', async () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <AssignRoleModal userId="u1" open onClose={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(
      screen.queryByText(/Chỉ hiển thị vai trò gán trực tiếp/),
    ).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getAllByRole('combobox')[0]);
    expect(
      (await screen.findAllByText('R5 — Giảng viên')).length,
    ).toBeGreaterThan(0);
    expect(
      (await screen.findAllByText('CVHT — Cố vấn học tập')).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText('R1 — Phòng Đào tạo')).not.toBeInTheDocument();
    expect(
      screen.queryByText('R2 — Ban lãnh đạo khoa'),
    ).not.toBeInTheDocument();
  });

  it('requires a unit when UNIT scope is selected', async () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <App>
          <AssignRoleModal userId="u1" open onClose={vi.fn()} />
        </App>
      </QueryClientProvider>,
    );
    fireEvent.mouseDown(screen.getAllByRole('combobox')[0]);
    fireEvent.click((await screen.findAllByText('R5 — Giảng viên'))[0]);
    fireEvent.click(screen.getByRole('radio', { name: 'Đơn vị' }));
    await screen.findByRole('combobox', { name: 'Đơn vị' });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(await screen.findByText('Chọn đơn vị')).toBeInTheDocument();
  });

  it('submits validity dates in ISO calendar-day format', async () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <App>
          <AssignRoleModal userId="u1" open onClose={vi.fn()} />
        </App>
      </QueryClientProvider>,
    );
    fireEvent.mouseDown(screen.getAllByRole('combobox')[0]);
    fireEvent.click((await screen.findAllByText('R5 — Giảng viên'))[0]);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await vi.waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0].validFrom).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
  });

  it('accepts a one-day appointment ending on the start date', async () => {
    render(
      <App>
        <AssignRoleModal userId="u1" open onClose={vi.fn()} />
      </App>,
    );
    fireEvent.mouseDown(screen.getAllByRole('combobox')[0]);
    fireEvent.click((await screen.findAllByText('R5 — Giảng viên'))[0]);
    const today = dayjs().format('YYYY-MM-DD');
    fireEvent.click(screen.getByLabelText('Có hiệu lực đến'));
    fireEvent.click(await screen.findByTitle(today));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await vi.waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        roleId: 'r5',
        scopeType: 'SYSTEM',
        validFrom: today,
        validTo: today,
      }),
    );
  });
});
