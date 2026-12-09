import {
  Alert,
  Button,
  Card,
  Empty,
  Flex,
  Segmented,
  Skeleton,
  Tabs,
} from 'antd';
import { useState } from 'react';
import type { Syllabus } from '../../syllabi/api/syllabi';
import { SyllabusActions } from '../../syllabi/components/SyllabusActions';
import { SyllabusSections } from '../../syllabi/components/SyllabusSections';
import {
  LANGUAGE_OPTIONS,
  NO_SYLLABUS,
  REQUEST_COPY_TAB_LABEL,
  SYLLABUS_STATUS_LABELS,
  type SyllabusLanguage,
} from '../../syllabi/constants/syllabusLabels';
import { useCourseSyllabus } from '../../syllabi/hooks/useSyllabus';

export function CourseSyllabusInlineSection({
  courseId,
}: {
  courseId: string;
}) {
  const { data, isPending, isError, error, refetch } =
    useCourseSyllabus(courseId);
  const [language, setLanguage] = useState<SyllabusLanguage>('vi');

  if (isError || error) {
    return (
      <Alert
        type="error"
        showIcon
        title="Không tải được đề cương chi tiết học phần."
        action={
          <Button size="small" onClick={() => void refetch()}>
            Thử lại
          </Button>
        }
      />
    );
  }

  if (isPending) {
    return (
      <Card title="Đề cương chi tiết học phần">
        <Skeleton active paragraph={{ rows: 5 }} />
      </Card>
    );
  }

  if (!data || (!('published' in data) && !('draft' in data))) {
    return null;
  }

  const revisions = [data.published, data.draft].filter(
    (revision): revision is Syllabus =>
      revision !== null && revision !== undefined,
  );

  const renderRevision = (revision: Syllabus) => {
    const canAttachPublished =
      data.canAttachToPublished && revision.status !== 'DRAFT';
    return (
      <SyllabusSections
        embedded
        syllabus={revision}
        course={data.course}
        programsUsing={data.programsUsing}
        language={language}
        attachTo={
          canAttachPublished
            ? {
                courseId: data.course.id,
                attachmentRules: data.attachmentRules,
                allowDelete: false,
              }
            : undefined
        }
      />
    );
  };

  return (
    <Card
      title="Đề cương chi tiết học phần"
      extra={
        <Flex align="center" gap="small" wrap="wrap">
          <Segmented
            size="small"
            options={[...LANGUAGE_OPTIONS]}
            value={language}
            onChange={setLanguage}
          />
          <SyllabusActions data={data} />
        </Flex>
      }
    >
      {revisions.length === 0 ? (
        <Empty description={NO_SYLLABUS} />
      ) : revisions.length === 1 ? (
        renderRevision(revisions[0]!)
      ) : (
        <Tabs
          size="small"
          items={revisions.map((revision) => ({
            key: revision.id,
            label:
              revision.revisionNumber === null
                ? REQUEST_COPY_TAB_LABEL
                : `${SYLLABUS_STATUS_LABELS[revision.status]} — Lần ${revision.revisionNumber}`,
            children: renderRevision(revision),
          }))}
        />
      )}
    </Card>
  );
}
