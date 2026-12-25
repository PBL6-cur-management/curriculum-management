import {
  Button,
  Flex,
  Form,
  Input,
  Radio,
  Segmented,
  Select,
} from 'antd';
import type { FormInstance, SelectProps } from 'antd';
import { useEffect, useId, useRef } from 'react';
import { useMe } from '../../../shared/auth/useMe';
import { semesterLabel } from '../../../shared/releases/semesters';
import {
  useCohorts,
  useSemesters,
} from '../../../shared/releases/useReleaseOptions';
import type {
  ChangeRequestType,
  ChangeTargetType,
} from '../api/changeRequests';
import {
  ORIGIN_LABELS,
  PROGRAM_LEVEL_REQUEST_HINT,
  REQUEST_TYPE_LABELS,
  TARGET_FIELD_HINT,
  TARGET_TYPE_LABELS,
  UNSUPPORTED_TYPE_HINT,
} from '../constants/changeRequestLabels';
import { REASON_MAX } from '../constants/changeRequestLimits';
import { useTargetLabel } from '../hooks/useChangeRequests';
import {
  basisNumberRules,
  reasonRules,
  titleRules,
  type RequestHeaderValues,
} from '../schema/requestRules';
import {
  canCreateProgramRequest,
  isRequestTypeAllowed,
  isTargetKindAllowed,
  TYPE_TARGETS,
  UNSUPPORTED_TYPES,
} from '../requestTypes';
import { TargetSelect } from './TargetSelect';

interface RequestHeaderFormProps {
  form: FormInstance<RequestHeaderValues>;
  mode: 'create' | 'edit';
  types: readonly ChangeRequestType[];
  initialValues?: Partial<RequestHeaderValues>;
  // "CODE — name" of the immutable target when editing an existing request.
  targetLabel?: string;
  onFinish: (values: RequestHeaderValues) => void;
  onCancel?: () => void;
  submitting: boolean;
}

const COURSE_LEVEL_TYPES: readonly ChangeRequestType[] = [
  'SYLLABUS_CONTENT',
  'GRADING_FORMULA',
  'OUTCOME',
  'COURSE_RELATION',
];
const PROGRAM_LEVEL_TYPES: readonly ChangeRequestType[] = [
  'CURRICULUM',
  'PROGRAM_INFO',
  'OUTCOME',
];
const OUTCOME_COURSE_VALUE = 'OUTCOME:COURSE';
const OUTCOME_PROGRAM_VALUE = 'OUTCOME:PROGRAM';
const OPTIONAL_RELEASE_HINT =
  'Không bắt buộc — Phòng Đào tạo sẽ chốt khi phê duyệt cuối';

interface GroupedTypeSelectProps {
  id?: string;
  value?: ChangeRequestType;
  targetType?: ChangeTargetType;
  disabled?: boolean;
  options: SelectProps['options'];
  onPick: (choice: string) => void;
}

function GroupedTypeSelect({
  id,
  value,
  targetType,
  disabled,
  options,
  onPick,
}: GroupedTypeSelectProps) {
  const selectValue =
    value === 'OUTCOME'
      ? targetType === 'PROGRAM'
        ? OUTCOME_PROGRAM_VALUE
        : OUTCOME_COURSE_VALUE
      : value;
  return (
    <Select
      id={id}
      value={selectValue}
      options={options}
      disabled={disabled}
      onChange={onPick}
      placeholder="Chọn loại đề xuất"
    />
  );
}

// Header of a request: type, target, title, reason, origin and the basis document (US-054, US-055).
export function RequestHeaderForm({
  form,
  mode,
  types,
  initialValues,
  targetLabel,
  onFinish,
  onCancel,
  submitting,
}: RequestHeaderFormProps) {
  const { data: me } = useMe();
  const { data: semesters = [], isPending: semestersPending } = useSemesters();
  const { data: cohorts = [], isPending: cohortsPending } = useCohorts();
  const canCreateProgram = canCreateProgramRequest(me);
  const requestType = Form.useWatch('requestType', form);
  const targetType = Form.useWatch('targetType', form);
  const targetId = Form.useWatch('targetId', form);
  const origin = Form.useWatch('origin', form);
  const kinds = requestType ? TYPE_TARGETS[requestType] : [];
  const editing = mode === 'edit';
  const isOrg = requestType === 'ORGANIZATION';
  const showEffectiveSemester = !isOrg;
  const showCohorts = !isOrg && requestType !== 'COURSE_RELATION';
  const readonlyTargetId = useId();
  const currentLabel = useTargetLabel(
    editing ? undefined : targetType,
    editing ? undefined : targetId || undefined,
  );

  // [A2]: Once `me` resolves on create, drop any prefilled requestType or targetType the caller may not use.
  useEffect(() => {
    if (editing || !me || !requestType) return;
    if (!isRequestTypeAllowed(me, requestType)) {
      form.setFieldsValue({
        requestType: undefined,
        targetType: undefined,
        targetId: undefined,
      });
      return;
    }
    if (targetType && !isTargetKindAllowed(me, requestType, targetType)) {
      const allowedKinds = TYPE_TARGETS[requestType].filter((kind) =>
        isTargetKindAllowed(me, requestType, kind),
      );
      const fallbackKind = allowedKinds[0];
      form.setFieldsValue({
        targetType: fallbackKind,
        targetId: '',
      });
    }
  }, [editing, form, me, requestType, targetType]);

  // Remember chosen target per kind so switching requestType/kind preserves prefill and selections
  const rememberedTargets = useRef<Partial<Record<ChangeTargetType, string>>>(
    initialValues?.targetType && initialValues.targetId
      ? { [initialValues.targetType]: initialValues.targetId }
      : {},
  );

  const isProgramOnlyType = (type: ChangeRequestType) =>
    type === 'CURRICULUM' || type === 'PROGRAM_INFO';
  const hasProgramLevelType = types.some(
    (type) =>
      isProgramOnlyType(type) ||
      (type === 'OUTCOME' && TYPE_TARGETS[type].includes('PROGRAM')),
  );

  // A type is offered to someone who holds one of its edit permissions somewhere; the server decides on the target.
  // Program-level CR types require R1 or R3 (Workflow B).
  const isOrgOnlyList = types.length === 1 && types[0] === 'ORGANIZATION';
  const formatOptionLabel = (type: ChangeRequestType, label?: string) => {
    const base = label ?? REQUEST_TYPE_LABELS[type];
    return UNSUPPORTED_TYPES.includes(type)
      ? `${base} — ${UNSUPPORTED_TYPE_HINT}`
      : base;
  };
  const courseGroupOptions = COURSE_LEVEL_TYPES.filter((type) =>
    types.includes(type),
  ).map((type) =>
    type === 'OUTCOME'
      ? {
          value: OUTCOME_COURSE_VALUE,
          disabled: !isTargetKindAllowed(me, 'OUTCOME', 'COURSE'),
          label: formatOptionLabel('OUTCOME', 'Chuẩn đầu ra học phần (CLO)'),
        }
      : {
          value: type,
          disabled: !isRequestTypeAllowed(me, type),
          label: formatOptionLabel(type),
        },
  );
  const programGroupOptions = PROGRAM_LEVEL_TYPES.filter((type) =>
    types.includes(type),
  ).map((type) =>
    type === 'OUTCOME'
      ? {
          value: OUTCOME_PROGRAM_VALUE,
          disabled: !isTargetKindAllowed(me, 'OUTCOME', 'PROGRAM'),
          label: formatOptionLabel(
            'OUTCOME',
            'Chuẩn đầu ra chương trình (PLO & Ma trận)',
          ),
        }
      : {
          value: type,
          disabled: !isRequestTypeAllowed(me, type),
          label: formatOptionLabel(type),
        },
  );
  const typeOptions: SelectProps['options'] = isOrgOnlyList
    ? [
        {
          value: 'ORGANIZATION',
          disabled: !isRequestTypeAllowed(me, 'ORGANIZATION'),
          label: formatOptionLabel('ORGANIZATION'),
        },
      ]
    : [
        ...(courseGroupOptions.length > 0
          ? [{ label: 'Cấp Học phần', options: courseGroupOptions }]
          : []),
        ...(programGroupOptions.length > 0
          ? [
              {
                label: 'Cấp Chương trình đào tạo',
                options: programGroupOptions,
              },
            ]
          : []),
      ];

  const onTypePick = (choice: string) => {
    if (choice === OUTCOME_COURSE_VALUE || choice === OUTCOME_PROGRAM_VALUE) {
      const nextKind: ChangeTargetType =
        choice === OUTCOME_PROGRAM_VALUE ? 'PROGRAM' : 'COURSE';
      const currentType = form.getFieldValue('targetType') as
        | ChangeTargetType
        | undefined;
      if (currentType === nextKind) {
        form.setFieldValue('requestType', 'OUTCOME');
        return;
      }
      form.setFieldsValue({
        requestType: 'OUTCOME',
        targetType: nextKind,
        targetId: rememberedTargets.current[nextKind] ?? '',
      });
      return;
    }
    const next = choice as ChangeRequestType;
    form.setFieldValue('requestType', next);
    if (next === 'COURSE_RELATION' || next === 'ORGANIZATION') {
      form.setFieldValue('cohortIds', []);
    }
    if (next === 'ORGANIZATION') {
      form.setFieldValue('effectiveSemesterId', undefined);
    }
    const supportedKinds = TYPE_TARGETS[next].filter((kind) =>
      isTargetKindAllowed(me, next, kind),
    );
    const currentType = form.getFieldValue('targetType') as
      | ChangeTargetType
      | undefined;
    if (currentType && supportedKinds.includes(currentType)) return;

    const initialKind = initialValues?.targetType;
    const nextKind =
      initialKind &&
      supportedKinds.includes(initialKind) &&
      rememberedTargets.current[initialKind]
        ? initialKind
        : (supportedKinds.find((kind) => rememberedTargets.current[kind]) ??
          supportedKinds[0]);
    form.setFieldsValue({
      targetType: nextKind,
      targetId: rememberedTargets.current[nextKind] ?? '',
    });
  };

  const selectedLabel = targetId
    ? {
        id: targetId,
        label:
          currentLabel.data ??
          (currentLabel.isError
            ? 'Không tải được thông tin đối tượng'
            : 'Đang tải thông tin đối tượng…'),
      }
    : undefined;

  return (
    <Form<RequestHeaderValues>
      form={form}
      layout="vertical"
      initialValues={{ origin: 'FACULTY', ...initialValues }}
      onValuesChange={(changed: Partial<RequestHeaderValues>, values) => {
        if ('targetId' in changed && values.targetType) {
          rememberedTargets.current[values.targetType] = values.targetId;
        }
      }}
      onFinish={onFinish}
      style={{ maxWidth: 720 }}
    >
      <Form.Item
        name="requestType"
        label="Loại đề xuất"
        rules={[{ required: true, message: 'Chọn loại đề xuất.' }]}
        extra={
          !editing && !canCreateProgram && hasProgramLevelType
            ? PROGRAM_LEVEL_REQUEST_HINT
            : undefined
        }
      >
        <GroupedTypeSelect
          targetType={targetType}
          options={typeOptions}
          disabled={editing || types.length === 1}
          onPick={onTypePick}
        />
      </Form.Item>
      <Form.Item name="targetType" hidden>
        <Input />
      </Form.Item>
      {kinds.length > 1 && !editing && (
        <Form.Item label="Đối tượng thuộc loại">
          <Segmented
            value={targetType}
            options={kinds.map((kind) => ({
              value: kind,
              label: TARGET_TYPE_LABELS[kind],
              disabled:
                Boolean(requestType) &&
                !isTargetKindAllowed(me, requestType, kind),
            }))}
            onChange={(next) => {
              form.setFieldsValue({
                targetType: next,
                targetId: rememberedTargets.current[next] ?? '',
              });
            }}
          />
        </Form.Item>
      )}
      {editing ? (
        <Form.Item
          htmlFor={readonlyTargetId}
          label={targetType ? TARGET_TYPE_LABELS[targetType] : 'Đối tượng'}
        >
          <Input id={readonlyTargetId} disabled value={targetLabel} />
        </Form.Item>
      ) : (
        <Form.Item
          name="targetId"
          label={targetType ? TARGET_TYPE_LABELS[targetType] : 'Đối tượng'}
          rules={[{ required: true, message: TARGET_FIELD_HINT }]}
          extra={TARGET_FIELD_HINT}
        >
          <TargetSelect
            targetType={targetType ?? kinds[0] ?? 'COURSE'}
            selectedLabel={selectedLabel}
            disabled={!requestType}
            placeholder={!requestType ? 'Chọn loại đề xuất trước' : undefined}
          />
        </Form.Item>
      )}
      <Form.Item name="title" label="Tiêu đề" rules={titleRules}>
        <Input />
      </Form.Item>
      <Form.Item name="reason" label="Lý do" rules={reasonRules}>
        <Input.TextArea rows={4} maxLength={REASON_MAX} showCount />
      </Form.Item>
      <Form.Item name="origin" label="Nguồn đề xuất">
        <Radio.Group
          options={(['FACULTY', 'UNIVERSITY'] as const).map((origin) => ({
            value: origin,
            label: ORIGIN_LABELS[origin],
          }))}
        />
      </Form.Item>
      <Form.Item
        name="basisDocumentNumber"
        label="Số văn bản"
        dependencies={['origin']}
        required={origin === 'UNIVERSITY'}
        rules={basisNumberRules(origin)}
      >
        <Input placeholder="Ví dụ 123/TTr-CNTT hoặc 123/QĐ-ĐHBK" />
      </Form.Item>
      {showEffectiveSemester && (
        <Form.Item
          name="effectiveSemesterId"
          label="Học kỳ hiệu lực dự kiến"
          extra={OPTIONAL_RELEASE_HINT}
        >
          <Select
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            loading={semestersPending}
            placeholder="Chọn học kỳ hiệu lực dự kiến"
            options={semesters.map((semester) => ({
              value: semester.id,
              label: semesterLabel(semester),
            }))}
          />
        </Form.Item>
      )}
      {showCohorts && (
        <Form.Item
          name="cohortIds"
          label="Các khóa áp dụng dự kiến"
          extra={OPTIONAL_RELEASE_HINT}
        >
          <Select
            mode="multiple"
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            loading={cohortsPending}
            placeholder="Chọn các khóa áp dụng dự kiến"
            options={cohorts.map((cohort) => ({
              value: cohort.id,
              label: `${cohort.cohortCode} (tuyển sinh ${cohort.intakeYear})`,
            }))}
          />
        </Form.Item>
      )}
      <Flex gap="small">
        <Button type="primary" htmlType="submit" loading={submitting}>
          {editing ? 'Lưu' : 'Tạo nháp & soạn nội dung'}
        </Button>
        {onCancel && <Button onClick={onCancel}>Hủy</Button>}
      </Flex>
    </Form>
  );
}
