import { Suspense, useEffect, useState } from 'react';
import {
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Avatar, Button, Flex, Layout, Menu, Skeleton, Tooltip } from 'antd';
import { Link, Outlet, useLocation } from 'react-router';
import { ROUTES } from '../../routes';
import { useLogout } from '../auth/useLogout';
import { useMe } from '../auth/useMe';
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
  // Back links return to the list as the user left it (filters, page).
  useEffect(() => rememberLocation(pathname, search), [pathname, search]);
  const { data: me } = useMe();
  const logoutMutation = useLogout();
  const selectedPath = selectedMenuPath(APP_MENU, pathname);
  const accountName = me?.fullName || 'Tài khoản của tôi';
  const toggleLabel = collapsed
    ? 'Mở thanh điều hướng'
    : 'Thu gọn thanh điều hướng';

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
                  width={collapsed ? 36 : 40}
                  height={collapsed ? 36 : 40}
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
