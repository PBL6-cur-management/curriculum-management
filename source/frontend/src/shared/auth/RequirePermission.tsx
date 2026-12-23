import { Button, Result } from 'antd';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ROUTES } from '../../routes';
import type { PermissionCode } from './permissions';
import { useCan } from './useCan';
import { useMe } from './useMe';

interface RequirePermissionProps {
  code: PermissionCode;
  excludePublicDemo?: boolean;
  children: ReactNode;
}

export function RequirePermission({
  code,
  children,
  excludePublicDemo,
}: RequirePermissionProps) {
  const navigate = useNavigate();
  const { data: me } = useMe();
  const blockedOnDemo = excludePublicDemo && me?.isPublicDemo;
  if (!useCan(code) || blockedOnDemo) {
    const availableRoles = me?.availableRoles ?? [];
    const activeRole =
      availableRoles.find((role) => role.roleCode === me?.activeRoleCode) ??
      availableRoles[0];
    return (
      <Result
        status="403"
        title="Bạn không có quyền truy cập trang này"
        subTitle={
          blockedOnDemo
            ? 'Tài khoản demo không được xem hồ sơ nhân sự.'
            : availableRoles.length > 1
              ? `Bạn đang dùng vai trò ${activeRole?.roleName ?? me?.activeRoleCode}. Bạn có thể đổi vai trò ở cuối thanh điều hướng bên trái.`
              : undefined
        }
        extra={
          <Button type="primary" onClick={() => void navigate(ROUTES.home)}>
            Về trang chính
          </Button>
        }
      />
    );
  }
  return children;
}
