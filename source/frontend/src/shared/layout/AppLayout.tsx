import { Suspense, useEffect, useState } from 'react';
import {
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
  Flex,
  Layout,
  Menu,
  Modal,
  Select,
  Skeleton,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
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
  const needsRoleSelection = hasMultipleRoles && !me?.activeRoleCode;
  const activeRoleLabel =
    availableRoles.find((r) => r.roleCode === me?.activeRoleCode)?.roleName ??
    me?.roles[0]?.roleName ??
    null;
  const toggleLabel = collapsed
    ? 'Mở thanh điều hướng'
    : 'Thu gọn thanh điều hướng';

  const handleSwitchRole = (roleCode: string, redirectHome = false) => {
    selectRole.mutate(roleCode, {
      onSuccess: (updated) => {
        const picked = updated.availableRoles.find(
          (r) => r.roleCode === roleCode,
        );
        void message.success(
          `Đã chuyển sang vai trò ${picked?.roleName ?? roleCode}.`,
        );
        if (redirectHome) {
          void navigate(ROUTES.home, { replace: true });
        }
      },
      onError: (err) => {
        void message.error(errorMessage(err, 'Không chuyển được vai trò.'));
      },
    });
  };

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
                  <img
                    src="/logo-dut.webp"
                    alt=""
                    width={40}
                    height={40}
                  />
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
            {hasMultipleRoles && !collapsed && (
              <div style={{ marginBottom: 8 }}>
                <Typography.Text
                  type="secondary"
                  style={{ fontSize: 11, display: 'block', marginBottom: 4 }}
                >
                  <SwapOutlined /> Vai trò đang làm việc
                </Typography.Text>
                <Select
                  size="small"
                  style={{ width: '100%' }}
                  aria-label="Chuyển đổi vai trò"
                  value={me?.activeRoleCode ?? undefined}
                  placeholder="Chọn vai trò"
                  loading={selectRole.isPending}
                  onChange={(code: string) => handleSwitchRole(code, true)}
                  options={availableRoles.map((r) => ({
                    value: r.roleCode,
                    label: r.roleName,
                  }))}
                />
              </div>
            )}
            {!hasMultipleRoles && activeRoleLabel && !collapsed && (
              <div style={{ marginBottom: 6 }}>
                <Tag color="blue" style={{ marginInlineEnd: 0, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {activeRoleLabel}
                </Tag>
              </div>
            )}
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
      <Modal
        open={needsRoleSelection}
        title="Chọn vai trò làm việc"
        footer={null}
        closable={false}
        maskClosable={false}
        width={460}
      >
        <Flex vertical gap="middle">
          <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
            Tài khoản của bạn được phân công nhiều vai trò. Chọn một vai trò để
            hệ thống hiển thị đúng chức năng và quyền hạn tương ứng (bạn có thể
            chuyển đổi lại bất cứ lúc nào ở thanh bên trái).
          </Typography.Paragraph>
          <Flex vertical gap="small">
            {availableRoles.map((role) => (
              <Button
                key={role.roleCode}
                size="large"
                block
                loading={selectRole.isPending}
                onClick={() => handleSwitchRole(role.roleCode, false)}
                style={{ textAlign: 'left', height: 'auto', padding: '10px 16px' }}
              >
                <Flex justify="space-between" align="center">
                  <Typography.Text strong>{role.roleName}</Typography.Text>
                  <Tag>{role.roleCode}</Tag>
                </Flex>
              </Button>
            ))}
          </Flex>
        </Flex>
      </Modal>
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
