import { Button, Card, Flex, Table, Tag, Typography } from 'antd';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '../../../routes';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import type {
  ProgramCohortRef,
  ProgramDetail,
  ProgramVersionRef,
} from '../api/programs';
import { VERSION_STATUS_COLORS } from '../../../shared/constants/versionLabels';
import {
  VERSION_STATUS_LABELS,
  versionWithDecision,
} from '../constants/programLabels';

interface ProgramVersionsSectionProps {
  program: ProgramDetail;
}

const sortCohortsDesc = (cohorts: readonly ProgramCohortRef[]) =>
  [...cohorts].sort(
    (a, b) =>
      b.intakeYear - a.intakeYear ||
      b.cohortCode.localeCompare(a.cohortCode, 'vi', { numeric: true }),
  );

// The versions of a program, and the way to the release (R1, the first Draft only) and to the history (MH-46).
// A released version opens its read-only detail (MH-47); the Draft opens the curriculum it is still built in.
export function ProgramVersionsSection({
  program,
}: ProgramVersionsSectionProps) {
  const canPublish = useCan(PERMISSIONS.versionPublish);
  const canManageSemesters = useCan(PERMISSIONS.semesterManage);
  const neverReleased = program.versions.every(
    (version) => version.status === 'DRAFT',
  );
  const draft = program.draftVersion;
  const cohortsByVersionId = new Map(
    (program.releasedVersions ?? []).map((released) => [
      released.id,
      sortCohortsDesc(released.cohorts),
    ]),
  );
  return (
    <Card
      title="Phiên bản"
      extra={
        <Flex gap="small" wrap>
          {canPublish && neverReleased && draft && (
            <Link
              to={generatePath(ROUTES.versionRelease, {
                programId: program.id,
                versionId: draft.id,
              })}
            >
              <Button type="primary">Ban hành phiên bản đầu tiên</Button>
            </Link>
          )}
        </Flex>
      }
    >
      <Table<ProgramVersionRef>
        rowKey="id"
        size="small"
        pagination={false}
        dataSource={program.versions}
        columns={[
          {
            title: 'Phiên bản',
            key: 'version',
            render: (_: unknown, version) => (
              <Link
                to={generatePath(
                  version.status === 'DRAFT'
                    ? ROUTES.curriculum
                    : ROUTES.versionDetail,
                  { programId: program.id, versionId: version.id },
                )}
              >
                {versionWithDecision(version)}
              </Link>
            ),
          },
          {
            title: 'Trạng thái',
            key: 'status',
            render: (_: unknown, version) => (
              <Tag color={VERSION_STATUS_COLORS[version.status]}>
                {VERSION_STATUS_LABELS[version.status]}
              </Tag>
            ),
          },
          {
            title: 'Khóa tuyển sinh áp dụng',
            key: 'cohorts',
            render: (_: unknown, version) => {
              if (version.status === 'DRAFT') {
                return <Typography.Text type="secondary">—</Typography.Text>;
              }
              const cohorts = cohortsByVersionId.get(version.id) ?? [];
              if (cohorts.length === 0) {
                return (
                  <Typography.Text type="secondary">Chưa gán</Typography.Text>
                );
              }
              return (
                <Flex wrap gap={4} className="tabular">
                  {cohorts.map((cohort) => (
                    <Tag key={cohort.id} style={{ marginInlineEnd: 0 }}>
                      {canManageSemesters ? (
                        <Link
                          to={generatePath(ROUTES.cohortDetail, {
                            cohortId: cohort.id,
                          })}
                        >
                          {cohort.cohortCode}
                        </Link>
                      ) : (
                        cohort.cohortCode
                      )}
                    </Tag>
                  ))}
                </Flex>
              );
            },
          },
        ]}
      />
    </Card>
  );
}
