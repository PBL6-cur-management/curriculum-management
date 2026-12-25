import { Suspense, useEffect, useState } from 'react';
import {
  CheckOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SafetyCertificateOutlined,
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
  accountMenu,
  openMenuGroups,
  selectedMenuPath,
  toMenuItems,
} from './menuItems';
import { rememberLocation } from './navigationMemory';
import {
  getActiveUnsavedGuards,
  runWithUnsavedGuardBypassed,
} from './unsavedChangesGuard';

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  // Back links return to the list as the user left it (filters, page).
  useEffect(() => rememberLocation(pathname, search), [pathname, search]);
  const { data: me } = useMe();
  const logoutMutation = useLogout();
  const selectRole = useSelectActiveRole();
  const selectedPath = selectedMenuPath(APP_MENU, pathname);
  const [{ path: menuPath, openKeys }, setMenuState] = useState(() => ({
    path: selectedPath,
    openKeys: openMenuGroups(APP_MENU, selectedPath),
  }));
  if (menuPath !== selectedPath) {
    setMenuState({
      path: selectedPath,
      openKeys: openMenuGroups(APP_MENU, selectedPath),
    });
  }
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

  const performSwitchRole = (
    roleCode: string,
    onBeforeNavigate?: () => void,
  ) => {
    selectRole.mutate(roleCode, {
      onSuccess: (updated) => {
        const picked = updated.availableRoles.find(
          (r) => r.roleCode === roleCode,
        );
        onBeforeNavigate?.();
        void message.success(
          `Đã chuyển sang vai trò ${picked?.roleName ?? 'đã chọn'}.`,
        );
        runWithUnsavedGuardBypassed(() => {
          void navigate(ROUTES.home, { replace: true });
        });
      },
      onError: (err) => {
        void message.error(errorMessage(err, 'Không chuyển được vai trò.'));
      },
    });
  };

  const handleSwitchRole = (roleCode: string) => {
    if (roleCode === activeRoleCode) return;
    const activeGuards = getActiveUnsavedGuards();
    if (activeGuards.length === 0) {
      performSwitchRole(roleCode);
      return;
    }
    const primary = activeGuards[0].prompt;
    modal.confirm({
      title: primary.title,
      content: primary.content,
      okText: primary.okText ?? 'Rời đi',
      cancelText: primary.cancelText ?? 'Ở lại',
      okButtonProps: { danger: true },
      onOk: () =>
        performSwitchRole(roleCode, () => {
          for (const guard of activeGuards) {
            guard.onDiscard?.();
          }
        }),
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
              <SafetyCertificateOutlined
                className={styles.roleBadge}
                aria-hidden
              />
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
            <Link
              className={styles.brand}
              to={ROUTES.home}
              aria-label="Trang chính"
            >
              <span className={styles.logoFrame}>
                <img
                  src="/logo-dut.webp"
                  alt=""
                  width={collapsed ? 32 : 40}
                  height={collapsed ? 32 : 40}
                />
              </span>
              {!collapsed && (
                <span className={styles.brandText}>
                  <span className={styles.brandTitle}>Quản lý</span>
                  <span className={styles.brandSubtitle}>
                    Chương trình đào tạo
                  </span>
                </span>
              )}
            </Link>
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
              openKeys={openKeys}
              onOpenChange={(keys) => {
                const openedKey = keys.find((key) => !openKeys.includes(key));
                setMenuState({
                  path: selectedPath,
                  openKeys: openedKey ? [openedKey] : [],
                });
              }}
              inlineIndent={16}
              style={{ borderInlineEnd: 'none' }}
              items={toMenuItems(
                accountMenu(me?.isPublicDemo),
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
              {me && !me.mustChangePassword && (
                <NotificationBell key={activeRoleCode} />
              )}
            </div>
            {!me?.mustChangePassword && hasMultipleRoles && activeRoleCode && (
              <Dropdown
                menu={{
                  items: roleMenuItems,
                  onClick: () => setRoleMenuOpen(false),
                }}
                trigger={['click']}
                placement="topLeft"
                open={roleMenuOpen}
                onOpenChange={setRoleMenuOpen}
              >
                <Tooltip
                  title={
                    collapsed
                      ? `Đổi vai trò · ${activeRoleLabel}`
                      : activeRoleLabel
                  }
                  placement="right"
                  open={roleMenuOpen ? false : undefined}
                >
                  <button
                    type="button"
                    className={styles.roleSwitcher}
                    disabled={selectRole.isPending}
                    aria-label="Chuyển đổi vai trò"
                    aria-expanded={roleMenuOpen}
                    aria-haspopup="menu"
                  >
                    <SafetyCertificateOutlined
                      className={styles.roleBadge}
                      aria-hidden
                    />
                    {!collapsed && (
                      <>
                        <span className={styles.roleLabel}>
                          {activeRoleLabel}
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
                    <SafetyCertificateOutlined
                      className={styles.roleBadge}
                      aria-hidden
                    />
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
