import { Flex } from 'antd';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '../../../routes';
import { hasPermission, PERMISSIONS } from '../../../shared/auth/permissions';
import { palette } from '../../../shared/design-system/tokens';
import { accountMenu, visibleLeaves } from '../../../shared/layout/menuItems';
import { useDashboard } from '../hooks/useDashboard';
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

interface MetricProps {
  label: string;
  to: string;
  count?: number;
  error: boolean;
  urgent?: boolean;
  note?: string;
}

function Metric({ label, to, count, error, urgent, note }: MetricProps) {
  return (
    <Link
      to={to}
      className={styles.metric}
      aria-label={`${label} ${error ? 'Không tải được số liệu' : (count ?? 'Đang tải')}${note ? ` ${note}` : ''}`}
    >
      <span>{label}</span>
      {error ? (
        <span>Không tải được số liệu</span>
      ) : (
        <strong
          style={{
            color: urgent && count ? palette.failStrong : palette.brandStrong,
          }}
        >
          {count ?? '…'}
        </strong>
      )}
      {note && <span>{note}</span>}
    </Link>
  );
}

export function HomePage() {
  const {
    me,
    canViewRequests,
    canApprove,
    canViewPrograms,
    queue,
    drafts,
    programs,
    pending,
    unread,
  } = useDashboard();
  const first = pending?.[0];
  const preview = canApprove ? queue.data?.slice(0, 5) : undefined;
  const leaves = visibleLeaves(
    accountMenu(me?.isPublicDemo),
    me?.permissions ?? [],
    me?.roles.map((role) => role.roleCode) ?? [],
    me?.canApprove ?? false,
  );
  return (
    <Flex vertical gap={20} className={styles.dashboard}>
      <section>
        <h1>Việc cần làm hôm nay</h1>
        <div className={styles.metrics}>
          {canApprove && (
            <Metric
              label="Đề xuất chờ tôi duyệt"
              to={ROUTES.approvalQueue}
              count={queue.data?.length}
              error={queue.isError}
              urgent
            />
          )}
          {canViewRequests && (
            <Metric
              label="Đề xuất nháp của tôi"
              to={ROUTES.changeRequests + '?mine=true&status=DRAFT'}
              count={drafts.data?.total}
              error={drafts.isError}
            />
          )}
          {canViewPrograms && (
            <Metric
              label="Phiên bản chờ hiệu lực kỳ tới"
              to={
                first
                  ? generatePath(ROUTES.versionDetail, first)
                  : ROUTES.programs
              }
              count={pending?.length}
              error={programs.isError}
              note={
                programs.data &&
                programs.data.total > programs.data.items.length
                  ? 'Trong 100 CTĐT đầu tiên'
                  : undefined
              }
            />
          )}
          <Metric
            label="Thông báo chưa đọc"
            to={ROUTES.notifications}
            count={unread.data?.count}
            error={unread.isError}
          />
        </div>
      </section>
      {!!preview?.length && (
        <section className={styles.preview}>
          <Flex justify="space-between" align="baseline" wrap gap={8}>
            <h2>Đề xuất chờ tôi duyệt</h2>
            <Link to={ROUTES.approvalQueue}>
              Xem tất cả ({queue.data?.length})
            </Link>
          </Flex>
          {preview.map((item) => (
            <Link
              className={styles.request}
              key={item.requestId}
              to={generatePath(ROUTES.changeRequestDetail, {
                requestId: item.requestId,
              })}
            >
              <b>{item.requestCode}</b>
              <span>{item.title}</span>
              <span>
                {item.daysWaiting
                  ? 'Đã chờ ' + item.daysWaiting + ' ngày'
                  : 'Hôm nay'}
              </span>
            </Link>
          ))}
        </section>
      )}
      {hasPermission(me, PERMISSIONS.semesterManage) && (
        <section
          className={styles.guide}
          style={{ background: palette.warnSoft }}
        >
          <h2>Quy trình mở học kỳ &amp; đón khóa tuyển sinh mới</h2>
          <ol>
            <li>
              <b>Bước 1 · Mở học kỳ</b>
              <Link to={ROUTES.semesters}>Tạo học kỳ mới</Link>, nhập ngày khai
              giảng và tạo khóa tuyển sinh mới.
            </li>
            <li>
              <b>Bước 2 · Nhân bản CTĐT</b>Nếu cần mở CTĐT mới, vào{' '}
              {canViewPrograms ? (
                <Link to={ROUTES.programs}>CTĐT hiện hành</Link>
              ) : (
                'CTĐT hiện hành'
              )}{' '}
              và bấm <strong>Nhân bản</strong>.
            </li>
            <li>
              <b>Bước 3 · Gán CTĐT cho khóa</b>
              <Link to={ROUTES.semesters}>
                Gán hàng loạt CTĐT cho khóa mới
              </Link>{' '}
              hoặc{' '}
              {hasPermission(me, PERMISSIONS.versionAssignCohort) ? (
                <Link to={ROUTES.cohortVersionAssignmentStart}>
                  chỉnh lịch gán từng ngành
                </Link>
              ) : (
                'chỉnh lịch gán từng ngành'
              )}
              .
            </li>
          </ol>
        </section>
      )}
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
