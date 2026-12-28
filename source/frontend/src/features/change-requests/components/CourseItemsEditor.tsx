import {
  Alert,
  App,
  Button,
  Card,
  Flex,
  Form,
  Input,
  Modal,
  Select,
  Skeleton,
  Table,
  Tag,
  Typography,
  theme,
} from 'antd';
import { useMemo, useState } from 'react';
import { ApiError } from '../../../shared/api/client';
import { useCan } from '../../../shared/auth/useCan';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { CourseSelect } from '../../../shared/courses/CourseSelect';
import { compareDecimals } from '../../../shared/decimal/decimal';
import {
  CREDITS_MESSAGE,
  CREDITS_PATTERN,
} from '../../../shared/forms/credits';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { useSubjectGroups } from '../../../shared/subject-groups/useSubjectGroups';
import type {
  ChangeRequestDetail,
  CourseInfo,
  CourseRelationRow,
} from '../api/changeRequests';
import {
  BLANK_MEANS_UNCHANGED,
  COURSE_FIELD_LABELS,
  COURSE_FIELDS,
  COURSE_TYPE_LABELS,
  MIN_SCORE_HINT,
  RELATION_CHOICES,
  SCORE_SCALE_10_MESSAGE,
  SCORE_SCALE_10_PATTERN,
  type EditableCourseField,
} from '../constants/courseItemLabels';
import {
  useCourseInfo,
  useCourseRelationRows,
  useReplaceAuthoredItems,
} from '../hooks/useChangeRequests';
import {
  additionFor,
  itemsFromState,
  relationChoiceLabel,
  relationReading,
  stateFromItems,
  type CourseItemsState,
} from '../utils/courseItems';

interface CourseItemsEditorProps {
  request: ChangeRequestDetail;
}

const SAVED = 'Đã lưu các thay đổi.';

function currentValue(
  course: CourseInfo,
  field: EditableCourseField,
): string | null {
  switch (field) {
    case 'courseName':
      return course.courseName;
    case 'credits':
      return course.credits;
    case 'courseType':
      return course.courseType;
    case 'ownerGroupId':
      return course.ownerGroup?.id ?? null;
  }
}

function sameValue(
  field: EditableCourseField,
  left: string | null,
  right: string | null,
) {
  if (field === 'credits' && left !== null && right !== null)
    return compareDecimals(left, right) === 0;
  return (left ?? '') === (right ?? '');
}

// COURSE_RELATION requests (US-053 AC4): course attributes and relations are typed in as items, saved together.
export function CourseItemsEditor({ request }: CourseItemsEditorProps) {
  const courseId = request.target.id;
  const { data: course } = useCourseInfo(courseId);
  const { data: relations } = useCourseRelationRows(courseId);
  if (!course || !relations) return <Skeleton active />;
  return <ItemsForm request={request} course={course} relations={relations} />;
}

interface ItemsFormProps {
  request: ChangeRequestDetail;
  course: CourseInfo;
  relations: CourseRelationRow[];
}

function ItemsForm({ request, course, relations }: ItemsFormProps) {
  const { token } = theme.useToken();
  const { message } = App.useApp();
  const save = useReplaceAuthoredItems(request.id);
  const [state, setItemsState] = useState<CourseItemsState>(() =>
    stateFromItems(request.authoredItems),
  );
  const [errorKey, setErrorKey] = useState<string | null>(null);
  // Any edit clears the mark on the refused row.
  const setState: React.Dispatch<React.SetStateAction<CourseItemsState>> = (
    next,
  ) => {
    setErrorKey(null);
    setItemsState(next);
  };
  const [adding, setAdding] = useState(false);
  const [courseLabels, setCourseLabels] = useState<Record<string, string>>({});
  const canPickGroup = useCan(PERMISSIONS.subjectGroupView);
  const { data: groups = [] } = useSubjectGroups(
    { facultyId: course.ownerFaculty.id, status: 'ACTIVE' },
    canPickGroup,
  );
  const groupOptions = useMemo(
    () =>
      groups.map((group) => ({
        value: group.id,
        label: `${group.groupCode} — ${group.groupName}`,
      })),
    [groups],
  );
  const editable = request.permissions.canEdit;
  const fields = COURSE_FIELDS.filter(
    (field) => field !== 'ownerGroupId' || canPickGroup,
  );

  const setField = (
    field: EditableCourseField,
    value: string | null | undefined,
  ) =>
    setState((current) => {
      const next = { ...current.fields };
      // Blank or equal to the current value means no item.
      if (
        value === undefined ||
        value === '' ||
        sameValue(field, value, currentValue(course, field))
      )
        delete next[field];
      else next[field] = value;
      return { ...current, fields: next };
    });

  const creditsInvalid = Boolean(
    state.fields.credits && !CREDITS_PATTERN.test(state.fields.credits),
  );
  const creditDelta =
    state.fields.credits && !creditsInvalid
      ? Number((Number(state.fields.credits) - Number(course.credits)).toFixed(2))
      : 0;

  const onSave = () => {
    if (creditsInvalid) {
      void message.error(CREDITS_MESSAGE);
      return;
    }
    const { items, keys } = itemsFromState(state);
    save.mutate(items, {
      onSuccess: () => void message.success(SAVED),
      onError: (error) => {
        const detail =
          error instanceof ApiError ? error.details?.[0]?.field : undefined;
        const index = detail
          ? Number(/^items\.(\d+)$/.exec(detail)?.[1])
          : Number.NaN;
        setErrorKey(Number.isNaN(index) ? null : (keys[index] ?? null));
        void message.error(errorMessage(error, 'Không lưu được các thay đổi.'));
      },
    });
  };

  const changes = itemsFromState(state).items.length;
  return (
    <Flex vertical gap="middle">
      <Card title="Thông tin học phần">
        <Table
          size="small"
          rowKey="field"
          pagination={false}
          dataSource={fields.map((field) => ({ field }))}
          onRow={({ field }) => ({
            style:
              errorKey === `field:${field}`
                ? { background: token.colorErrorBg }
                : undefined,
          })}
          columns={[
            {
              title: 'Thuộc tính',
              render: (_v, { field }) => COURSE_FIELD_LABELS[field],
            },
            {
              title: 'Hiện tại',
              render: (_v, { field }) =>
                field === 'ownerGroupId'
                  ? (course.ownerGroup?.groupCode ?? '—')
                  : field === 'courseType'
                    ? COURSE_TYPE_LABELS[course.courseType]
                    : (currentValue(course, field) ?? '—'),
            },
            {
              title: 'Giá trị mới',
              render: (_v, { field }) => (
                <FieldInput
                  field={field}
                  value={state.fields[field]}
                  disabled={!editable}
                  groupOptions={groupOptions}
                  onChange={(value) => setField(field, value)}
                />
              ),
            },
          ]}
        />
        <Typography.Text type="secondary">
          {BLANK_MEANS_UNCHANGED}
        </Typography.Text>
        {creditDelta !== 0 && state.fields.credits && (
          <Alert
            type="warning"
            showIcon
            style={{ marginTop: 12 }}
            title={`Thay đổi số tín chỉ (${course.credits} → ${state.fields.credits}, ${creditDelta > 0 ? `tăng +${creditDelta}` : `giảm ${Math.abs(creditDelta)}`} TC)`}
            description={`Tổng số tín chỉ của các CTĐT sử dụng học phần này sẽ ${creditDelta > 0 ? `tăng thêm ${creditDelta}` : `giảm ${Math.abs(creditDelta)}`} TC khi cập nhật khung chương trình mới (cần điều chỉnh định mức tín chỉ tương ứng để tránh lệch tín chỉ). Các phiên bản CTĐT đã ban hành trước đó vẫn giữ nguyên ${course.credits} TC.`}
          />
        )}
      </Card>
      <Card
        title="Quan hệ học phần"
        extra={
          editable && (
            <Button onClick={() => setAdding(true)}>Thêm quan hệ</Button>
          )
        }
      >
        <RelationTable
          course={course}
          relations={relations}
          state={state}
          setState={setState}
          courseLabels={courseLabels}
          errorKey={errorKey}
          editable={editable}
        />
      </Card>
      {errorKey && (
        <Alert
          type="error"
          showIcon
          title="Một mục bị từ chối; kiểm tra dòng được tô đỏ."
        />
      )}
      {editable && (
        <Flex>
          <Button
            type="primary"
            onClick={onSave}
            loading={save.isPending}
            disabled={creditsInvalid}
          >
            Lưu thay đổi{changes > 0 ? ` (${changes})` : ''}
          </Button>
        </Flex>
      )}
      {adding && (
        <AddRelationModal
          currentId={course.id}
          existingKeys={
            new Set([
              ...relations
                .filter((rel) => state.relationEdits[rel.id]?.kind !== 'remove')
                .map(
                  (rel) =>
                    `${rel.sourceCourse.id}:${rel.targetCourse.id}:${rel.relationType}`,
                ),
              ...state.additions.map(
                (add) =>
                  `${add.sourceCourseId}:${add.targetCourseId}:${add.relationType}`,
              ),
            ])
          }
          onClose={() => setAdding(false)}
          onAdd={(addition, otherId, otherLabel) => {
            if (otherLabel) {
              setCourseLabels((prev) => ({ ...prev, [otherId]: otherLabel }));
            }
            setState((current) => ({
              ...current,
              additions: [...current.additions, addition],
            }));
            setAdding(false);
          }}
        />
      )}
    </Flex>
  );
}

interface FieldInputProps {
  field: EditableCourseField;
  value: string | null | undefined;
  disabled: boolean;
  groupOptions: { value: string; label: string }[];
  onChange: (value: string | null | undefined) => void;
}

function FieldInput({
  field,
  value,
  disabled,
  groupOptions,
  onChange,
}: FieldInputProps) {
  const label = COURSE_FIELD_LABELS[field];
  if (field === 'courseType')
    return (
      <Select
        aria-label={label}
        allowClear
        disabled={disabled}
        value={value ?? undefined}
        onChange={(next: string | undefined) => onChange(next)}
        options={Object.entries(COURSE_TYPE_LABELS).map(([key, text]) => ({
          value: key,
          label: text,
        }))}
        style={{ minWidth: 200 }}
      />
    );
  if (field === 'ownerGroupId')
    return (
      <Select
        aria-label={label}
        allowClear
        disabled={disabled}
        value={value ?? undefined}
        onChange={(next: string | undefined) => onChange(next)}
        options={groupOptions}
        placeholder="Chọn nhóm"
        style={{ minWidth: 240 }}
      />
    );
  const invalid =
    field === 'credits' && value ? !CREDITS_PATTERN.test(value) : false;
  return (
    <Flex vertical gap={2}>
      <Input
        aria-label={label}
        disabled={disabled}
        status={invalid ? 'error' : undefined}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        inputMode={field === 'credits' ? 'decimal' : undefined}
      />
      {invalid && (
        <Typography.Text type="danger">{CREDITS_MESSAGE}</Typography.Text>
      )}
    </Flex>
  );
}

interface RelationTableProps {
  course: CourseInfo;
  relations: CourseRelationRow[];
  state: CourseItemsState;
  setState: React.Dispatch<React.SetStateAction<CourseItemsState>>;
  courseLabels: Readonly<Record<string, string>>;
  errorKey: string | null;
  editable: boolean;
}

function additionKey(addition: CourseItemsState['additions'][number]) {
  return `${addition.sourceCourseId}:${addition.targetCourseId}:${addition.relationType}`;
}

function AdditionRelationText({
  courseId,
  addition,
  knownLabel,
}: {
  courseId: string;
  addition: CourseItemsState['additions'][number];
  knownLabel?: string;
}) {
  const currentIs = addition.sourceCourseId === courseId ? 'source' : 'target';
  const otherId =
    currentIs === 'source' ? addition.targetCourseId : addition.sourceCourseId;
  const { data: fetched } = useCourseInfo(knownLabel ? '' : otherId);
  const label = relationChoiceLabel(addition.relationType, currentIs);
  const otherLabel =
    knownLabel ??
    (fetched ? `${fetched.courseCode} — ${fetched.courseName}` : 'Đang tải…');
  return (
    <Tag
      color="success"
      style={{
        maxWidth: '100%',
        whiteSpace: 'normal',
        overflowWrap: 'anywhere',
        height: 'auto',
        lineHeight: 1.4,
      }}
    >
      {label} {otherLabel}
      {addition.minScore ? ` (ngưỡng ${addition.minScore})` : ''}
    </Tag>
  );
}

function RelationTable({
  course,
  relations,
  state,
  setState,
  courseLabels,
  errorKey,
  editable,
}: RelationTableProps) {
  const { token } = theme.useToken();
  const [editing, setEditing] = useState<CourseRelationRow | null>(null);
  const edit = (
    relationId: string,
    value: CourseItemsState['relationEdits'][string] | null,
  ) =>
    setState((current) => {
      const next = { ...current.relationEdits };
      if (value === null) delete next[relationId];
      else next[relationId] = value;
      return { ...current, relationEdits: next };
    });
  return (
    <>
      <Table
        size="small"
        rowKey="id"
        pagination={false}
        locale={{ emptyText: 'Học phần chưa có quan hệ' }}
        dataSource={relations}
        onRow={(relation) => ({
          style:
            errorKey === `relation:${relation.id}`
              ? { background: token.colorErrorBg }
              : undefined,
        })}
        columns={[
          {
            title: 'Quan hệ',
            render: (_v, relation) => relationReading(relation, course.id),
          },
          {
            title: 'Ngưỡng điểm',
            render: (_v, relation) => {
              const change = state.relationEdits[relation.id];
              if (change?.kind === 'remove')
                return <Tag color="error">Xóa</Tag>;
              if (change?.kind === 'update')
                return (
                  <>
                    {relation.minScore ?? '—'} →{' '}
                    <strong>{change.minScore ?? '—'}</strong>
                  </>
                );
              return relation.minScore ?? '—';
            },
          },
          {
            title: 'Thao tác',
            render: (_v, relation) =>
              !editable ? null : state.relationEdits[relation.id] ? (
                <Button
                  type="link"
                  size="small"
                  onClick={() => edit(relation.id, null)}
                >
                  Hoàn tác
                </Button>
              ) : (
                <Flex gap="small">
                  {relation.relationType === 'PREREQUISITE' && (
                    <Button
                      type="link"
                      size="small"
                      onClick={() => setEditing(relation)}
                    >
                      Sửa ngưỡng
                    </Button>
                  )}
                  <Button
                    type="link"
                    danger
                    size="small"
                    onClick={() => edit(relation.id, { kind: 'remove' })}
                  >
                    Xóa
                  </Button>
                </Flex>
              ),
          },
        ]}
      />
      {state.additions.length > 0 && (
        <Table
          style={{ marginTop: 12 }}
          size="small"
          rowKey={additionKey}
          pagination={false}
          dataSource={state.additions}
          onRow={(addition) => {
            const index = state.additions.findIndex(
              (item) => additionKey(item) === additionKey(addition),
            );
            return {
              style:
                errorKey === `add:${index}`
                  ? { background: token.colorErrorBg }
                  : undefined,
            };
          }}
          columns={[
            {
              title: 'Quan hệ thêm mới',
              render: (_v, addition) => {
                const otherId =
                  addition.sourceCourseId === course.id
                    ? addition.targetCourseId
                    : addition.sourceCourseId;
                return (
                  <AdditionRelationText
                    courseId={course.id}
                    addition={addition}
                    knownLabel={courseLabels[otherId]}
                  />
                );
              },
            },
            {
              title: 'Thao tác',
              render: (_v, addition) =>
                editable && (
                  <Button
                    type="link"
                    danger
                    size="small"
                    onClick={() => {
                      const key = additionKey(addition);
                      setState((current) => ({
                        ...current,
                        additions: current.additions.filter(
                          (item) => additionKey(item) !== key,
                        ),
                      }));
                    }}
                  >
                    Bỏ
                  </Button>
                ),
            },
          ]}
        />
      )}
      {editing && (
        <MinScoreModal
          relation={editing}
          onClose={() => setEditing(null)}
          onSave={(minScore) => {
            edit(editing.id, { kind: 'update', minScore });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

interface MinScoreModalProps {
  relation: CourseRelationRow;
  onClose: () => void;
  onSave: (minScore: string | null) => void;
}

function MinScoreModal({ relation, onClose, onSave }: MinScoreModalProps) {
  const [form] = Form.useForm<{ minScore?: string }>();
  return (
    <Modal
      open
      title="Sửa ngưỡng điểm"
      okText="Đồng ý"
      cancelText="Hủy"
      onCancel={onClose}
      onOk={() => form.submit()}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{ minScore: relation.minScore ?? '' }}
        onFinish={({ minScore }) =>
          onSave(minScore?.trim() ? minScore.trim() : null)
        }
      >
        <Form.Item
          name="minScore"
          label="Ngưỡng điểm"
          extra={MIN_SCORE_HINT}
          rules={[
            {
              pattern: SCORE_SCALE_10_PATTERN,
              message: SCORE_SCALE_10_MESSAGE,
            },
          ]}
        >
          <Input inputMode="decimal" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

interface AddRelationModalProps {
  currentId: string;
  existingKeys: ReadonlySet<string>;
  onClose: () => void;
  onAdd: (
    addition: ReturnType<typeof additionFor>,
    otherId: string,
    otherLabel?: string,
  ) => void;
}

interface AddValues {
  choice: (typeof RELATION_CHOICES)[number]['key'];
  otherId: string;
  minScore?: string;
}

function AddRelationModal({
  currentId,
  existingKeys,
  onClose,
  onAdd,
}: AddRelationModalProps) {
  const [form] = Form.useForm<AddValues>();
  const [duplicateError, setDuplicateError] = useState<string | null>(null);
  const choiceKey = Form.useWatch('choice', form);
  const otherId = Form.useWatch('otherId', form);
  const { data: pickedCourse } = useCourseInfo(otherId ?? '');
  // The score threshold only applies to a prerequisite; a PRIOR relation is rejected by the server with one.
  const allowsMinScore =
    RELATION_CHOICES.find((item) => item.key === choiceKey)?.type ===
    'PREREQUISITE';
  return (
    <Modal
      open
      centered
      title="Thêm quan hệ"
      okText="Thêm"
      cancelText="Hủy"
      onCancel={onClose}
      onOk={() => form.submit()}
    >
      <Form<AddValues>
        form={form}
        layout="vertical"
        onValuesChange={() => setDuplicateError(null)}
        onFinish={(values) => {
          const next = additionFor(
            values.choice,
            currentId,
            values.otherId,
            allowsMinScore && values.minScore?.trim()
              ? values.minScore.trim()
              : null,
          );
          if (existingKeys.has(additionKey(next))) {
            setDuplicateError(
              'Quan hệ này đã tồn tại trong danh sách hiện tại hoặc danh sách thêm mới.',
            );
            return;
          }
          const label = pickedCourse
            ? `${pickedCourse.courseCode} — ${pickedCourse.courseName}`
            : undefined;
          onAdd(next, values.otherId, label);
        }}
      >
        <Form.Item
          name="choice"
          label="Quan hệ"
          rules={[{ required: true, message: 'Chọn quan hệ.' }]}
        >
          <Select
            placeholder="Chọn quan hệ"
            options={RELATION_CHOICES.map((choice) => ({
              value: choice.key,
              label: choice.label,
            }))}
          />
        </Form.Item>
        <Form.Item
          name="otherId"
          label="Học phần liên quan"
          rules={[{ required: true, message: 'Chọn học phần.' }]}
        >
          <CourseSelect excludeIds={[currentId]} />
        </Form.Item>
        {allowsMinScore && (
          <Form.Item
            name="minScore"
            label="Ngưỡng điểm"
            extra={MIN_SCORE_HINT}
            rules={[
              {
                pattern: SCORE_SCALE_10_PATTERN,
                message: SCORE_SCALE_10_MESSAGE,
              },
            ]}
          >
            <Input inputMode="decimal" />
          </Form.Item>
        )}
        {duplicateError && (
          <Alert type="error" showIcon title={duplicateError} />
        )}
      </Form>
    </Modal>
  );
}
