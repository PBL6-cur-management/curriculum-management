import { Button, Flex, Popover, Typography } from 'antd';
import { useState } from 'react';
import { Link, generatePath } from 'react-router';
import { ROUTES } from '../../../routes';
import { palette } from '../../../shared/design-system/tokens';
import type { ProgramCohortRef, ProgramReleasedVersion } from '../api/programs';
import { NO_COHORT_LABEL } from '../constants/programLabels';

interface CohortLinksProps {
  programId: string;
  versions: ProgramReleasedVersion[];
}

const INLINE_COUNT = 3;

const cohortLabel = ({ cohortCode, intakeYear }: ProgramCohortRef) =>
  cohortCode.includes(String(intakeYear))
    ? cohortCode
    : `${cohortCode} (${intakeYear})`;

export function CohortLinks({ programId, versions }: CohortLinksProps) {
  const [open, setOpen] = useState(false);
  // Versions arrive oldest first, so a cohort attached to several keeps the newest one it follows.
  const followed = new Map<
    string,
    { cohort: ProgramCohortRef; versionId: string }
  >();
  for (const version of versions) {
    for (const cohort of version.cohorts) {
      followed.set(cohort.id, { cohort, versionId: version.id });
    }
  }
  if (!followed.size) {
    return (
      <Typography.Text type="secondary">{NO_COHORT_LABEL}</Typography.Text>
    );
  }
  const entries = [...followed.values()].sort(
    (a, b) =>
      b.cohort.intakeYear - a.cohort.intakeYear ||
      b.cohort.cohortCode.localeCompare(a.cohort.cohortCode, 'vi', {
        numeric: true,
      }),
  );
  const remaining = entries.length - INLINE_COUNT;
  const curriculumPath = (versionId: string) =>
    generatePath(ROUTES.curriculum, { programId, versionId });

  return (
    <Flex vertical gap={2} align="flex-start">
      {entries.slice(0, INLINE_COUNT).map(({ cohort, versionId }) => (
        <Link
          key={cohort.id}
          to={curriculumPath(versionId)}
          style={{ fontVariantNumeric: 'tabular-nums', lineHeight: 1.35 }}
        >
          {cohortLabel(cohort)}
        </Link>
      ))}
      {remaining > 0 && (
        <Popover
          title="Các khóa tuyển sinh áp dụng"
          trigger="click"
          placement="bottomLeft"
          open={open}
          onOpenChange={setOpen}
          content={
            <Flex
              vertical
              gap={4}
              style={{
                maxHeight: 280,
                minWidth: 140,
                overflow: 'auto',
              }}
            >
              {entries.map(({ cohort, versionId }) => (
                <Link
                  key={cohort.id}
                  to={curriculumPath(versionId)}
                  onClick={() => setOpen(false)}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {cohortLabel(cohort)}
                </Link>
              ))}
            </Flex>
          }
        >
          <Button
            type="link"
            size="small"
            aria-expanded={open}
            style={{
              padding: 0,
              height: 'auto',
              fontSize: 12,
              lineHeight: 1.4,
              color: palette.brand,
            }}
          >
            Xem thêm
          </Button>
        </Popover>
      )}
    </Flex>
  );
}
