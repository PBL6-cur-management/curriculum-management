import {
  Alert,
  Button,
  Card,
  Collapse,
  Flex,
  Result,
  Tag,
  Typography,
} from 'antd';
import { Link } from 'react-router';
import { ApiError } from '../../../shared/api/client';
import {
  diffSectionLabel,
  GRADING_DIFF_SECTION_KEYS,
} from '../../../shared/diffs/diffSectionLabel';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type { VersionComparison } from '../api/releases';
import { COMPARISON_OPERATIONS } from '../constants/releaseLabels';
import { comparisonPath } from '../utils/versionComparison';
import { ComparisonFieldsTable } from './ComparisonFieldsTable';

interface VersionComparisonSectionsProps extends Pick<
  VersionComparison,
  'unpinnedBefore' | 'unpinnedAfter'
> {
  programId: string;
  beforeVersionId: string;
  afterVersionId: string;
  sections: (Omit<VersionComparison['sections'][number], 'key'> & {
    key: string;
  })[];
}
export function ReleaseQueryError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  if (
    error instanceof ApiError &&
    (error.status === 403 || error.status === 404)
  )
    return (
      <Result
        status={error.status === 403 ? '403' : '404'}
        title={
          error.status === 403
            ? 'Bạn không có quyền xem dữ liệu này'
            : 'Không tìm thấy dữ liệu được yêu cầu'
        }
        extra={<Button onClick={retry}>Thử lại</Button>}
      />
    );
  return (
    <Alert
      type="error"
      showIcon
      title={errorMessage(error, 'Không tải được dữ liệu. Vui lòng thử lại.')}
      action={<Button onClick={retry}>Thử lại</Button>}
    />
  );
}
export function VersionComparisonSections({
  sections,
  programId,
  beforeVersionId,
  afterVersionId,
  unpinnedBefore = [],
  unpinnedAfter = [],
}: VersionComparisonSectionsProps) {
  return (
    <Collapse
      defaultActiveKey={sections.map((section) => section.key)}
      items={sections.map((section) => {
        const title = diffSectionLabel(section.key, section.title);
        const missing =
          section.key === 'SYLLABI' &&
          (unpinnedBefore.length > 0 || unpinnedAfter.length > 0);
        return {
          key: section.key,
          label: title,
          children: (
            <Flex vertical gap="middle">
              {missing && (
                <Alert
                  type="warning"
                  showIcon
                  title="Không thể so sánh nội dung đề cương chưa được ghim"
                  description={
                    <>
                      {unpinnedBefore.length > 0 && (
                        <div>
                          Phiên bản trước chưa ghim đề cương cho{' '}
                          {unpinnedBefore.join(', ')}.
                        </div>
                      )}
                      {unpinnedAfter.length > 0 && (
                        <div>
                          Phiên bản sau chưa ghim đề cương cho{' '}
                          {unpinnedAfter.join(', ')}.
                        </div>
                      )}
                    </>
                  }
                />
              )}
              {GRADING_DIFF_SECTION_KEYS.includes(section.key) &&
                section.rows.length > 0 && (
                  <Alert
                    type="info"
                    showIcon
                    title="Thay đổi công thức điểm hoặc thành phần đánh giá ảnh hưởng đến cách tính điểm học phần."
                  />
                )}
              {!missing && section.rows.length === 0 && (
                <Typography.Text>Không thay đổi</Typography.Text>
              )}
              {COMPARISON_OPERATIONS.map((operation) => {
                const rows = section.rows.filter(
                  (row) => row.change === operation.change,
                );
                return rows.length === 0 ? null : (
                  <section
                    key={operation.change}
                    aria-label={`${title} — ${operation.label}`}
                  >
                    <Tag color={operation.color}>
                      {operation.label} ({rows.length})
                    </Tag>
                    {rows.map((row) => (
                      <Card key={row.itemKey} size="small" title={row.label}>
                        <ComparisonFieldsTable fields={row.fields} />
                        {row.syllabusComparison && (
                          <Link
                            to={comparisonPath(
                              programId,
                              beforeVersionId,
                              afterVersionId,
                              row.syllabusComparison.courseId,
                            )}
                          >
                            Xem khác biệt đề cương
                          </Link>
                        )}
                      </Card>
                    ))}
                  </section>
                );
              })}
            </Flex>
          ),
        };
      })}
    />
  );
}
