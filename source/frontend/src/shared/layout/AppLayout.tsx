import { Suspense, useEffect, useState } from 'react';
import {
  CheckOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SwapOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  App,
  Avatar,
  Button,
  Dropdown,
  Flex,
  Layout,
  Menu,
  Skeleton,
  Tooltip,
} from 'antd';
import type { MenuProps } from 'antd';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { ROUTES } from '../../routes';
import { useLogout } from '../auth/useLogout';
import { useMe } from '../auth/useMe';
import { useSelectActiveRole } from '../auth/useSelectActiveRole';
import { errorMessage } from '../forms/applyFieldErrors';
import { NotificationBell } from '../notifications/NotificationBell';
import styles from './AppLayout.module.css';
import {
  APP_MENU,
  openMenuGroups,
  selectedMenuPath,
  toMenuItems,
} from './menuItems';
import { rememberLocation } from './navigationMemory';

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { message } = App.useApp();
  // Back links return to the list as the user left it (filters, page).
  useEffect(() => rememberLocation(pathname, search), [pathname, search]);
  const { data: me } = useMe();
  const logoutMutation = useLogout();
  const selectRole = useSelectActiveRole();
  const selectedPath = selectedMenuPath(APP_MENU, pathname);
  const accountName = me?.fullName || 'Tài khoản của tôi';
  const availableRoles = me?.availableRoles ?? [];
  const hasMultipleRoles = availableRoles.length > 1;
  const activeRoleCode =
    me?.activeRoleCode ??
    availableRoles[0]?.roleCode ??
    me?.roles[0]?.roleCode ??
    null;
  const activeRoleLabel =
    availableRoles.find((r) => r.roleCode === activeRoleCode)?.roleName ??
    me?.roles[0]?.roleName ??
    null;
  const toggleLabel = collapsed
    ? 'Mở thanh điều hướng'
    : 'Thu gọn thanh điều hướng';

  const handleSwitchRole = (roleCode: string) => {
    if (roleCode === activeRoleCode) return;
    selectRole.mutate(roleCode, {
      onSuccess: (updated) => {
        const picked = updated.availableRoles.find(
          (r) => r.roleCode === roleCode,
        );
        void message.success(
          `Đã chuyển sang vai trò ${picked?.roleName ?? roleCode}.`,
        );
        void navigate(ROUTES.home, { replace: true });
      },
      onError: (err) => {
        void message.error(errorMessage(err, 'Không chuyển được vai trò.'));
      },
    });
  };

  const roleMenuItems: MenuProps['items'] = [
    {
      type: 'group',
      label: 'Chuyển vai trò làm việc',
      children: availableRoles.map((role) => {
        const isActive = role.roleCode === activeRoleCode;
        return {
          key: role.roleCode,
          onClick: () => handleSwitchRole(role.roleCode),
          label: (
            <div className={styles.roleMenuOption}>
              <span
                className={`${styles.roleMenuCode} ${isActive ? styles.roleMenuCodeActive : ''}`}
              >
                {role.roleCode}
              </span>
              <span className={styles.roleMenuName}>{role.roleName}</span>
              {isActive && <CheckOutlined className={styles.roleMenuCheck} />}
            </div>
          ),
        };
      }),
    },
  ];

  return (
    <Layout hasSider style={{ minHeight: '100vh' }}>
      <Layout.Sider
        className={styles.sidebar}
        theme="light"
        width={256}
        collapsedWidth={68}
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        breakpoint="lg"
        trigger={null}
      >
        <div className={styles.sidebarInner} data-collapsed={collapsed}>
          <div className={styles.brandRow}>
            {!collapsed && (
              <Link
                className={styles.brand}
                to={ROUTES.home}
                aria-label="Trang chính"
              >
                <span className={styles.logoFrame}>
                  <img src="/logo-dut.webp" alt="" width={40} height={40} />
                </span>
                <span className={styles.brandText}>
                  <span className={styles.brandTitle}>Quản lý</span>
                  <span className={styles.brandSubtitle}>
                    Chương trình đào tạo
                  </span>
                </span>
              </Link>
            )}
            <Tooltip title={toggleLabel} placement="right">
              <Button
                className={styles.collapseButton}
                type="text"
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                aria-label={toggleLabel}
                aria-expanded={!collapsed}
                aria-controls="app-navigation"
                onClick={() => setCollapsed((current) => !current)}
              />
            </Tooltip>
          </div>

          <nav
            id="app-navigation"
            className={styles.navigation}
            aria-label="Điều hướng chính"
          >
            <Menu
              mode="inline"
              selectedKeys={[selectedPath]}
              defaultOpenKeys={openMenuGroups(APP_MENU, selectedPath)}
              style={{ borderInlineEnd: 'none' }}
              items={toMenuItems(
                APP_MENU,
                me?.permissions ?? [],
                me?.roles.map((role) => role.roleCode) ?? [],
                me?.canApprove ?? false,
              )}
            />
          </nav>

          <div className={styles.footer}>
            <div className={styles.accountRow}>
              <Tooltip
                title={accountName}
                placement="right"
                trigger={['hover', 'focus']}
              >
                <Link
                  className={styles.account}
                  to={ROUTES.account}
                  aria-label={accountName}
                >
                  <Avatar
                    size={28}
                    icon={<UserOutlined />}
                    className={styles.avatar}
                  />
                  {!collapsed && (
                    <span className={styles.accountName}>{accountName}</span>
                  )}
                </Link>
              </Tooltip>
              <NotificationBell />
            </div>
            {hasMultipleRoles && activeRoleCode && (
              <Dropdown
                menu={{ items: roleMenuItems }}
                trigger={['click']}
                placement="topLeft"
              >
                <Tooltip
                  title={
                    collapsed
                      ? `Đổi vai trò · ${activeRoleLabel ?? activeRoleCode}`
                      : activeRoleLabel
                  }
                  placement="right"
                >
                  <button
                    type="button"
                    className={styles.roleSwitcher}
                    disabled={selectRole.isPending}
                    aria-label="Chuyển đổi vai trò"
                  >
                    <span className={styles.roleBadge}>{activeRoleCode}</span>
                    {!collapsed && (
                      <>
                        <span className={styles.roleLabel}>
                          {activeRoleLabel ?? activeRoleCode}
                        </span>
                        <SwapOutlined className={styles.roleSwapIcon} />
                      </>
                    )}
                  </button>
                </Tooltip>
              </Dropdown>
            )}
            {!hasMultipleRoles && activeRoleLabel && (
              <Tooltip
                title={activeRoleLabel}
                placement="right"
                trigger={['hover', 'focus']}
              >
                <div
                  className={styles.roleReadonly}
                  tabIndex={collapsed ? 0 : undefined}
                  aria-label={activeRoleLabel}
                >
                  {activeRoleCode && (
                    <span className={styles.roleBadge}>{activeRoleCode}</span>
                  )}
                  {!collapsed && (
                    <span className={styles.roleLabel}>{activeRoleLabel}</span>
                  )}
                </div>
              </Tooltip>
            )}
            <Tooltip
              title={collapsed ? 'Đăng xuất' : undefined}
              placement="right"
            >
              <Button
                type="text"
                danger
                block
                className={styles.logout}
                icon={<LogoutOutlined />}
                aria-label="Đăng xuất"
                loading={logoutMutation.isPending}
                onClick={() => logoutMutation.mutate()}
              >
                {!collapsed && 'Đăng xuất'}
              </Button>
            </Tooltip>
          </div>
        </div>
      </Layout.Sider>
      <Layout.Content className={styles.content}>
        <Suspense key={pathname} fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </Layout.Content>
    </Layout>
  );
}

function PageSkeleton() {
  return (
    <Flex vertical gap={24} aria-busy="true">
      <Skeleton.Input active style={{ width: 280, height: 28 }} />
      <Skeleton active paragraph={{ rows: 8 }} title={false} />
    </Flex>
  );
}
