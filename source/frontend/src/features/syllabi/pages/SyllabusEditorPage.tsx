import { App, Flex, Result, Tabs, Tooltip } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import {
  generatePath,
  Link,
  useBlocker,
  useParams,
  useSearchParams,
} from 'react-router';
import { ROUTES } from '../../../routes';
import { ApiError } from '../../../shared/api/client';
import {
  REQUEST_ID_PARAM,
  TAB_PARAM,
} from '../../../shared/change-requests/requestParams';
import { AttachmentPanel } from '../components/AttachmentPanel';
import { AssessmentCloTab } from '../components/AssessmentCloTab';
import { CloTab } from '../components/CloTab';
import { GradeFormulaTab } from '../components/GradeFormulaTab';
import { SyllabusContentForm } from '../components/SyllabusContentForm';
import { WeeklyContentTable } from '../components/WeeklyContentTable';
import {
  BACK_TO_SYLLABUS,
  CLO_TAB_DISABLED_TOOLTIP,
  CONTENT_TAB_DISABLED_TOOLTIP,
  EDITOR_TAB_LABELS,
  GRADING_TAB_DISABLED_TOOLTIP,
  LEAVE_TAB_BODY,
  LEAVE_TAB_CANCEL,
  LEAVE_TAB_OK,
  LEAVE_TAB_TITLE,
  LEAVE_PAGE_BODY,
  NOT_DIRECTLY_EDITABLE,
} from '../constants/syllabusLabels';
import { useCourseSyllabus } from '../hooks/useSyllabus';
import type { EditorTabProps } from '../types';
import {
  BackLink,
  PageHeader,
  PageSkeleton,
} from '../../../shared/design-system';
import {
  isUnsavedGuardBypassed,
  registerUnsavedGuard,
} from '../../../shared/layout/unsavedChangesGuard';

// The order users see. Each tab is enabled by the right that writes it: text, weekly rows and files by syllabus.edit,
// CLOs by clo.edit, formula and mappings by gradingFormula.edit.
const contentRight = (props: EditorTabProps) => props.canEditContent;
const EDITOR_TABS = [
  {
    key: 'content',
    label: EDITOR_TAB_LABELS.content,
    render: (props: EditorTabProps) => <SyllabusContentForm {...props} />,
    enabled: contentRight,
    disabledHint: CONTENT_TAB_DISABLED_TOOLTIP,
  },
  {
    key: 'clos',
    label: EDITOR_TAB_LABELS.clos,
    render: (props: EditorTabProps) => <CloTab {...props} />,
    // CLOs are written with clo.edit, not syllabus.edit; the tab stays visible but off without it.
    enabled: (props: EditorTabProps) => props.canEditClos,
    disabledHint: CLO_TAB_DISABLED_TOOLTIP,
  },
  {
    key: 'formula',
    label: EDITOR_TAB_LABELS.formula,
    render: (props: EditorTabProps) => <GradeFormulaTab {...props} />,
    enabled: (props: EditorTabProps) => props.canEditGradingFormula,
    disabledHint: GRADING_TAB_DISABLED_TOOLTIP,
  },
  {
    key: 'mapping',
    label: EDITOR_TAB_LABELS.mapping,
    render: (props: EditorTabProps) => <AssessmentCloTab {...props} />,
    enabled: (props: EditorTabProps) => props.canEditGradingFormula,
    disabledHint: GRADING_TAB_DISABLED_TOOLTIP,
  },
  {
    key: 'weekly',
    label: EDITOR_TAB_LABELS.weekly,
    render: (props: EditorTabProps) => <WeeklyContentTable {...props} />,
    enabled: contentRight,
    disabledHint: CONTENT_TAB_DISABLED_TOOLTIP,
  },
  {
    key: 'attachments',
    label: EDITOR_TAB_LABELS.attachments,
    render: (props: EditorTabProps) => <AttachmentPanel {...props} />,
    enabled: contentRight,
    disabledHint: CONTENT_TAB_DISABLED_TOOLTIP,
  },
] satisfies readonly EditorTab[];

interface EditorTab {
  key: string;
  label: string;
  render: (props: EditorTabProps) => React.ReactNode;
  enabled?: (props: EditorTabProps) => boolean;
  disabledHint?: string;
}

export function SyllabusEditorPage() {
  const { courseId = '' } = useParams();
  const { modal } = App.useApp();
  const [searchParams] = useSearchParams();
  const requestId = searchParams.get(REQUEST_ID_PARAM) ?? undefined;
  const requestedTab = searchParams.get(TAB_PARAM) ?? EDITOR_TABS[0].key;
  const [chosenTab, setChosenTab] = useState(requestedTab);
  const [dirty, setDirty] = useState(false);
  const blocker = useBlocker(() => dirty && !isUnsavedGuardBypassed());
  const onDirtyChange = useCallback((value: boolean) => setDirty(value), []);
  const { data, isPending, error } = useCourseSyllabus(courseId, requestId);
  useEffect(() => {
    if (!dirty) return;
    return registerUnsavedGuard({
      isDirty: () => true,
      prompt: {
        title: LEAVE_TAB_TITLE,
        content: LEAVE_PAGE_BODY,
        okText: LEAVE_TAB_OK,
        cancelText: LEAVE_TAB_CANCEL,
      },
      onDiscard: () => setDirty(false),
    });
  }, [dirty]);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    const confirmation = modal.confirm({
      title: LEAVE_TAB_TITLE,
      content: LEAVE_PAGE_BODY,
      okText: LEAVE_TAB_OK,
      cancelText: LEAVE_TAB_CANCEL,
      okButtonProps: { danger: true },
      onOk: () => blocker.proceed(),
      onCancel: () => blocker.reset(),
    });
    return () => confirmation.destroy();
  }, [blocker, modal]);
  useEffect(() => {
    if (!dirty) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [dirty]);

  if (isPending) return <PageSkeleton />;
  if (!data) {
    if (error instanceof ApiError && error.status === 403)
      return (
        <Result status="403" title="Bạn không có quyền sửa đề cương này" />
      );
    return <Result status="404" title="Không tìm thấy học phần" />;
  }
  const {
    course,
    draft,
    editPath,
    attachmentRules,
    canEditClos,
    canEditGradingFormula,
  } = data;
  const canEditContent = editPath === 'DIRECT';
  const backLink = requestId
    ? generatePath(ROUTES.changeRequestEdit, { requestId })
    : generatePath(ROUTES.syllabus, { courseId });
  const backLabel = requestId ? 'Về đề xuất' : BACK_TO_SYLLABUS;
  if (!draft || !(canEditContent || canEditClos || canEditGradingFormula))
    return (
      <Result
        status="info"
        title={NOT_DIRECTLY_EDITABLE}
        extra={<Link to={backLink}>{backLabel}</Link>}
      />
    );
  const tabProps: EditorTabProps = {
    courseId,
    syllabus: draft,
    attachmentRules,
    canEditClos,
    canEditContent,
    canEditGradingFormula,
    onDirtyChange,
    onNavigateTab: (tabKey) => goTo(tabKey),
  };
  // Working copies of change requests also support syllabus attachments.
  const shownTabs = EDITOR_TABS;
  const isEnabled = (tab: EditorTab) =>
    tab.enabled ? tab.enabled(tabProps) : true;
  // A link that names a tab the caller cannot use lands on the first one they can.
  const activeTab = shownTabs.some(
    (tab) => tab.key === chosenTab && isEnabled(tab),
  )
    ? chosenTab
    : (shownTabs.find(isEnabled)?.key ?? chosenTab);

  function goTo(tabKey: string) {
    if (tabKey === activeTab) return;
    if (!dirty) {
      setChosenTab(tabKey);
      return;
    }
    modal.confirm({
      title: LEAVE_TAB_TITLE,
      content: LEAVE_TAB_BODY,
      okText: LEAVE_TAB_OK,
      cancelText: LEAVE_TAB_CANCEL,
      okButtonProps: { danger: true },
      onOk: () => {
        setDirty(false);
        setChosenTab(tabKey);
      },
    });
  }

  return (
    <Flex vertical gap="middle">
      <BackLink to={backLink}>{backLabel}</BackLink>
      <PageHeader
        title={
          <>
            Sửa đề cương — {course.courseCode} {course.courseName}
          </>
        }
      />
      <Tabs
        destroyOnHidden
        activeKey={activeTab}
        onChange={goTo}
        items={shownTabs.map((tab: EditorTab) => {
          const disabled = !isEnabled(tab);
          return {
            key: tab.key,
            label: disabled ? (
              <Tooltip title={tab.disabledHint}>{tab.label}</Tooltip>
            ) : (
              tab.label
            ),
            disabled,
            children: disabled ? null : tab.render(tabProps),
          };
        })}
      />
    </Flex>
  );
}
