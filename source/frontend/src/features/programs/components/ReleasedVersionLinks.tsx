import { Button, Flex, Popover, Tag, Tooltip, Typography } from 'antd';
import { useState } from 'react';
import { Link, generatePath } from 'react-router';
import { ROUTES } from '../../../routes';
import { VERSION_STATUS_COLORS } from '../../../shared/constants/versionLabels';
import { palette } from '../../../shared/design-system/tokens';
import type { ProgramReleasedVersion } from '../api/programs';
import {
  NO_RELEASED_VERSION_LABEL,
  VERSION_STATUS_LABELS,
  versionLabel,
} from '../constants/programLabels';

interface ReleasedVersionLinksProps {
  programId: string;
  versions: ProgramReleasedVersion[];
}

const INLINE_COUNT = 2;
const versionOrder = new Intl.Collator('vi', { numeric: true });

function VersionDetails({ version }: { version: ProgramReleasedVersion }) {
  return (
    <Flex vertical>
      <span>Văn bản phê duyệt: {version.decisionNumber || '—'}</span>
      <span>Năm ban hành: {version.releaseYear ?? '—'}</span>
    </Flex>
  );
}

export function ReleasedVersionLinks({
  programId,
  versions,
}: ReleasedVersionLinksProps) {
  const [open, setOpen] = useState(false);
  if (!versions.length) {
    return (
      <Typography.Text type="secondary">
        {NO_RELEASED_VERSION_LABEL}
      </Typography.Text>
    );
  }

  const sorted = versions.toSorted(
    (a, b) =>
      versionOrder.compare(b.versionNumber ?? '', a.versionNumber ?? '') ||
      (b.releaseYear ?? 0) - (a.releaseYear ?? 0),
  );
  const remaining = sorted.length - INLINE_COUNT;
  const versionPath = (versionId: string) =>
    generatePath(ROUTES.curriculum, { programId, versionId });

  return (
    <Flex vertical gap={2} align="flex-start">
      {sorted.slice(0, INLINE_COUNT).map((version) => (
        <Flex key={version.id} align="center" gap={6}>
          <Tooltip
            title={<VersionDetails version={version} />}
            trigger={['hover', 'focus']}
          >
            <Link
              to={versionPath(version.id)}
              style={{
                fontVariantNumeric: 'tabular-nums',
                lineHeight: 1.35,
              }}
            >
              {versionLabel(version)}
            </Link>
          </Tooltip>
          {version.status === 'ACTIVE' && (
            <Tag
              color={VERSION_STATUS_COLORS.ACTIVE}
              variant="filled"
              style={{
                marginInlineEnd: 0,
                fontSize: 11,
                lineHeight: '16px',
                paddingInline: 5,
              }}
            >
              {VERSION_STATUS_LABELS.ACTIVE}
            </Tag>
          )}
        </Flex>
      ))}
      {remaining > 0 && (
        <Popover
          title="Các phiên bản đã ban hành"
          trigger="click"
          placement="bottomLeft"
          open={open}
          onOpenChange={setOpen}
          content={
            <Flex
              vertical
              gap={10}
              style={{
                maxHeight: 300,
                maxWidth: 'min(340px, calc(100vw - 56px))',
                overflow: 'auto',
                overflowWrap: 'anywhere',
              }}
            >
              {sorted.map((version) => (
                <Flex key={version.id} vertical gap={2}>
                  <Flex align="center" gap={8} wrap>
                    <Link
                      to={versionPath(version.id)}
                      onClick={() => setOpen(false)}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {versionLabel(version)}
                    </Link>
                    <Tag color={VERSION_STATUS_COLORS[version.status]}>
                      {VERSION_STATUS_LABELS[version.status]}
                    </Tag>
                  </Flex>
                  <VersionDetails version={version} />
                </Flex>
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
