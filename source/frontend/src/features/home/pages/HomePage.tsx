import { Flex } from 'antd';
import { Link } from 'react-router';
import { ROUTES } from '../../../routes';
import { useMe } from '../../../shared/auth/useMe';
import { accountMenu, visibleLeaves } from '../../../shared/layout/menuItems';
import styles from './HomePage.module.css';

const SECTIONS: { title: string; paths: string[] }[] = [
  {
    title: 'Đề xuất và phê duyệt',
    paths: [
      ROUTES.approvalQueue,
      ROUTES.changeRequests,
      ROUTES.approvalDelegations,
      ROUTES.notifications,
      ROUTES.approvalWorkflow,
    ],
  },
  {
    title: 'Chương trình và học phần',
    paths: [ROUTES.majors, ROUTES.programs, ROUTES.courses, ROUTES.semesters],
  },
  {
    title: 'Báo cáo',
    paths: [
      ROUTES.reportComparison,
      ROUTES.reportCredits,
      ROUTES.reportStatistics,
    ],
  },
  {
    title: 'Quản trị',
    paths: [
      ROUTES.users,
      ROUTES.orgUnits,
      ROUTES.knowledgeBlocks,
      ROUTES.subjectGroups,
      ROUTES.permissionMatrix,
    ],
  },
];

export function HomePage() {
  const { data: me } = useMe();
  const availableRoles = me?.availableRoles ?? [];
  const activeRoleCode =
    me?.activeRoleCode ??
    availableRoles[0]?.roleCode ??
    me?.roles[0]?.roleCode ??
    null;
  const activeRoleLabel =
    availableRoles.find((role) => role.roleCode === activeRoleCode)?.roleName ??
    me?.roles[0]?.roleName ??
    null;
  const leaves = visibleLeaves(
    accountMenu(me?.isPublicDemo),
    me?.permissions ?? [],
    me?.roles.map((role) => role.roleCode) ?? [],
    me?.canApprove ?? false,
  );

  return (
    <Flex vertical gap={20} className={styles.home}>
      <header className={styles.header}>
        <h1>{me?.fullName ? `Xin chào, ${me.fullName}` : 'Trang chính'}</h1>
        {activeRoleLabel && <p className={styles.role}>{activeRoleLabel}</p>}
      </header>
      <nav className={styles.directory} aria-label="Lối tắt">
        {SECTIONS.map((section) => {
          const links = section.paths
            .map((path) => leaves.find((leaf) => leaf.path === path))
            .filter((leaf) => leaf !== undefined);
          return links.length ? (
            <section key={section.title}>
              <h2>{section.title}</h2>
              {links.map((leaf) => (
                <Link key={leaf.path} to={leaf.path!}>
                  {leaf.label}
                </Link>
              ))}
            </section>
          ) : null;
        })}
      </nav>
    </Flex>
  );
}
