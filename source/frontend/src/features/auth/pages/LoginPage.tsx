import type { CSSProperties } from 'react';
import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Form, Input, Tag, Typography } from 'antd';
import { Navigate, useLocation, useNavigate } from 'react-router';
import type { LoginRedirectState } from '../../../shared/auth/RequireAuth';
import { useMe } from '../../../shared/auth/useMe';
import { useSelectActiveRole } from '../../../shared/auth/useSelectActiveRole';
import { palette } from '../../../shared/design-system/tokens';
import { ROUTES } from '../../../routes';
import type { LoginRequest } from '../api/auth';
import { LoginShowcase } from '../components/LoginShowcase';
import styles from '../components/LoginPage.module.css';
import { useLogin } from '../hooks/useLogin';
import { REQUIRED_PASSWORD, REQUIRED_USERNAME } from '../schema/authRules';

const BRAND_VARS = {
  '--login-deep': '#00547c',
  '--login-brand': palette.brand,
  '--login-brand-strong': palette.brandStrong,
  '--login-on-brand': palette.white,
  '--login-canvas': palette.slate50,
  '--login-surface': palette.white,
  '--login-border': palette.slate200,
  '--login-ink': palette.slate800,
  '--login-muted': palette.slate500,
  '--login-fill': palette.slate100,
  '--block-general': palette.brand,
  '--block-core': palette.pass,
  '--block-major': palette.warn,
} as CSSProperties;

export function LoginPage() {
  const { data: me } = useMe();
  const loginMutation = useLogin();
  const selectRole = useSelectActiveRole();
  const navigate = useNavigate();
  const [form] = Form.useForm<LoginRequest>();
  const from =
    (useLocation().state as LoginRedirectState | null)?.from ?? ROUTES.home;
  const pendingRoleChoice =
    me && (me.availableRoles?.length ?? 0) > 1 && !me.activeRoleCode;
  if (me && !pendingRoleChoice) return <Navigate to={from} replace />;

  const onFinish = (values: LoginRequest) =>
    loginMutation.mutate(values, {
      onSuccess: (signedIn) => {
        const roles = signedIn.availableRoles ?? [];
        if (roles.length <= 1 || signedIn.activeRoleCode) {
          void navigate(from, { replace: true });
        }
      },
    });

  const onPickRole = (roleCode: string) =>
    selectRole.mutate(roleCode, {
      onSuccess: () => void navigate(from, { replace: true }),
    });

  return (
    <div className={styles.page} style={BRAND_VARS}>
      <section className={styles.brand}>
        <div className={styles.gridOverlay} aria-hidden="true" />
        <div className={styles.radialGlow} aria-hidden="true" />

        <header className={styles.brandHeader}>
          <div className={styles.identity}>
            <span className={styles.logoFrame}>
              <img src="/logo-dut.webp" alt="Logo Trường Đại học Bách khoa" />
            </span>
            <p className={styles.unit}>
              ĐẠI HỌC ĐÀ NẴNG · TRƯỜNG ĐẠI HỌC BÁCH KHOA
            </p>
          </div>
          <div className={styles.headlineBlock}>
            <h1 className={styles.headline}>
              Hệ thống Quản lý Chương trình đào tạo
            </h1>
            <p className={styles.subtitle}>
              Chuẩn hóa khung chương trình, đề cương học phần, chuẩn đầu ra và
              quy trình phê duyệt đa cấp.
            </p>
          </div>
        </header>

        <div className={styles.showcaseSlot}>
          <LoginShowcase />
        </div>

        <footer className={styles.brandFooter}>
          <span>Khoa Công nghệ Thông tin · Trường Đại học Bách khoa</span>
          <span>Cổng quản trị &amp; đào tạo nội bộ</span>
        </footer>
      </section>

      <main className={styles.formSide}>
        <div className={styles.card}>
          {pendingRoleChoice ? (
            <>
              <div className={styles.cardHeader}>
                <Typography.Title level={3} className={styles.cardTitle}>
                  Chọn vai trò đăng nhập
                </Typography.Title>
                <Typography.Paragraph className={styles.cardSubtitle}>
                  Xin chào {me.fullName}. Chọn vai trò để hệ thống hiển thị đúng
                  quyền hạn làm việc.
                </Typography.Paragraph>
              </div>
              {selectRole.isError && (
                <Alert
                  type="error"
                  showIcon
                  title={selectRole.error.message}
                  style={{ marginBottom: 16 }}
                />
              )}
              <Flex vertical gap="small">
                {me.availableRoles.map((role) => (
                  <Button
                    key={role.roleCode}
                    size="large"
                    block
                    loading={selectRole.isPending}
                    onClick={() => onPickRole(role.roleCode)}
                    style={{
                      textAlign: 'left',
                      height: 'auto',
                      padding: '12px 16px',
                    }}
                  >
                    <Flex justify="space-between" align="center">
                      <Typography.Text strong>{role.roleName}</Typography.Text>
                      <Tag color="blue">{role.roleCode}</Tag>
                    </Flex>
                  </Button>
                ))}
              </Flex>
            </>
          ) : (
            <>
              <div className={styles.cardHeader}>
                <Typography.Title level={3} className={styles.cardTitle}>
                  Đăng nhập hệ thống
                </Typography.Title>
                <Typography.Paragraph className={styles.cardSubtitle}>
                  Dành cho giảng viên và cán bộ quản lý đào tạo
                </Typography.Paragraph>
              </div>

              {loginMutation.isError && (
                <Alert
                  type="error"
                  showIcon
                  title={loginMutation.error.message}
                  style={{ marginBottom: 20 }}
                />
              )}

              <Form<LoginRequest>
                form={form}
                layout="vertical"
                onFinish={onFinish}
                requiredMark={false}
              >
                <Form.Item
                  name="username"
                  label="Tên đăng nhập"
                  rules={REQUIRED_USERNAME}
                >
                  <Input
                    size="large"
                    prefix={<UserOutlined style={{ color: palette.slate400 }} />}
                    placeholder="Nhập mã cán bộ hoặc tên đăng nhập"
                    autoComplete="username"
                    autoFocus
                  />
                </Form.Item>
                <Form.Item
                  name="password"
                  label="Mật khẩu"
                  rules={REQUIRED_PASSWORD}
                  style={{ marginBottom: 24 }}
                >
                  <Input.Password
                    size="large"
                    prefix={<LockOutlined style={{ color: palette.slate400 }} />}
                    placeholder="Nhập mật khẩu"
                    autoComplete="current-password"
                  />
                </Form.Item>
                <Button
                  type="primary"
                  htmlType="submit"
                  size="large"
                  block
                  loading={loginMutation.isPending}
                  className={styles.submitBtn}
                >
                  Đăng nhập
                </Button>
              </Form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
