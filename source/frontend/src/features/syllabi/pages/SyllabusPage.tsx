import { PendingSyllabusBanner } from '../components/PendingSyllabusBanner';
import { Alert, Empty, Flex, Result, Tabs } from 'antd';
import { generatePath, Link, useParams, useSearchParams } from 'react-router';
import { ROUTES } from '../../../routes';
import { ApiError } from '../../../shared/api/client';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { REQUEST_ID_PARAM } from '../../../shared/change-requests/requestParams';
import { RequestDraftBanner } from '../../../shared/change-requests/RequestDraftBanner';
import { VERSION_ID_PARAM } from '../../../shared/releases/versionParams';
import type { Syllabus } from '../api/syllabi';
import { SyllabusActions } from '../components/SyllabusActions';
import { SyllabusHistoryTab } from '../components/SyllabusHistoryTab';
import { SyllabusSections } from '../components/SyllabusSections';
import {
  HISTORY_TAB_LABEL,
  REQUEST_COPY_TAB_LABEL,
  BACK_TO_COURSE,
  NO_SYLLABUS,
  SYLLABUS_STATUS_LABELS,
} from '../constants/syllabusLabels';
import { useCourseSyllabus } from '../hooks/useSyllabus';
import {
  BackLink,
  formatEmpty,
  PageHeader,
  PageSkeleton,
} from '../../../shared/design-system';

export function SyllabusPage() {
  const { courseId = '' } = useParams();
  const [searchParams] = useSearchParams();
  // A request's working copy is shown as the Draft when the link carries the request id (F-13).
  const requestId = searchParams.get(REQUEST_ID_PARAM) ?? undefined;
  // A link from a released version carries its id: the page then shows the revision that version pins (US-079).
  const versionId = searchParams.get(VERSION_ID_PARAM) ?? undefined;
  const { data, isPending, error } = useCourseSyllabus(
    courseId,
    requestId,
    versionId,
  );
  const canViewCourse = useCan(PERMISSIONS.courseView);
  if (isPending) return <PageSkeleton />;
  if (!data) {
    if (error instanceof ApiError && error.status === 403)
      return (
        <Result status="403" title="Bạn không có quyền xem đề cương này" />
      );
    return <Result status="404" title="Không tìm thấy học phần" />;
  }
  const revisions = [
    data.published,
    ...(data.pendingRevisions ?? []),
    data.draft,
  ].filter((revision): revision is Syllabus => revision !== null);
  return (
    <Flex vertical gap="middle">
      {requestId ? (
        <BackLink to={generatePath(ROUTES.changeRequestEdit, { requestId })}>
          Về đề xuất
        </BackLink>
      ) : (
        canViewCourse && (
          <BackLink
            to={generatePath(ROUTES.courseDetail, { courseId: data.course.id })}
          >
            {BACK_TO_COURSE}
          </BackLink>
        )
      )}
      <PageHeader
        title={`${data.course.courseCode} — ${data.course.courseName}`}
        actions={<SyllabusActions data={data} />}
      />
      <PendingSyllabusBanner data={data} />
      <RequestDraftBanner request={data.draft?.sourceRequest ?? null} />
      {data.version && (
        <Alert
          type="info"
          showIcon
          title={`Đề cương theo phiên bản ${formatEmpty(data.version.versionNumber)} của chương trình ${data.version.programCode}`}
          description={
            <Link
              to={generatePath(ROUTES.versionDetail, {
                programId: data.version.programId,
                versionId: data.version.id,
              })}
            >
              Về phiên bản
            </Link>
          }
        />
      )}
      {revisions.length === 0 ? (
        <Empty description={NO_SYLLABUS} />
      ) : (
        <Tabs
          key={requestId}
          defaultActiveKey={requestId ? data.draft?.id : undefined}
          items={[
            ...revisions.map((revision) => {
              const canAttachWorkingCopy =
                Boolean(requestId && revision.sourceRequest) &&
                data.editPath === 'DIRECT' &&
                revision.status === 'DRAFT';
              const canAttachPublished =
                data.canAttachToPublished && revision.status === 'PUBLISHED';
              return {
                key: revision.id,
                label:
                  revision.revisionNumber === null
                    ? REQUEST_COPY_TAB_LABEL
                    : `${SYLLABUS_STATUS_LABELS[revision.status]} — bản ${revision.revisionNumber}`,
                children: (
                  <SyllabusSections
                    syllabus={revision}
                    course={data.course}
                    programsUsing={data.programsUsing}
                    attachTo={
                      canAttachWorkingCopy || canAttachPublished
                        ? {
                            courseId: data.course.id,
                            attachmentRules: data.attachmentRules,
                            allowDelete: canAttachWorkingCopy,
                          }
                        : undefined
                    }
                  />
                ),
              };
            }),
            {
              key: 'history',
              label: HISTORY_TAB_LABEL,
              children: (
                <SyllabusHistoryTab
                  courseId={data.course.id}
                  course={data.course}
                  programsUsing={data.programsUsing}
                />
              ),
            },
          ]}
        />
      )}
    </Flex>
  );
}
