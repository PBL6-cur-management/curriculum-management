import {
  App,
  AutoComplete,
  Checkbox,
  Col,
  Flex,
  Form,
  Input,
  Modal,
  Radio,
  Row,
  Select,
  Tooltip,
  Typography,
} from 'antd';
import { CourseSelect } from '../../../shared/courses/CourseSelect';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import type { Curriculum, CurriculumItem } from '../api/curriculum';
import {
  ELECTIVE_KIND_LABELS,
  HT_DA_LABEL,
  TQ_DA_LABEL,
} from '../constants/curriculumLabels';
import { useCreateItem, useUpdateItem } from '../hooks/useCurriculum';
import {
  CURRICULUM_FORM_LIMITS,
  CURRICULUM_SCORE_RULES,
} from '../schema/curriculumRules';

interface CurriculumItemModalProps {
  curriculum: Curriculum;
  // null = a new row.
  item: CurriculumItem | null;
  defaultTrackId?: string;
  onClose: () => void;
}

interface CurriculumItemFormValues {
  courseId?: string;
  plannedSemester?: number;
  blockSymbol?: string | null;
  isElective: boolean;
  trackId?: string | null;
  electiveGroupId?: string | null;
  htDa: boolean;
  tqDa: boolean;
  minStudiedScore?: string | null;
  minTransferScore?: string | null;
  note?: string | null;
}

const blankToNull = (text: string | null | undefined) => {
  const trimmed = text?.trim();
  return trimmed ? trimmed : null;
};

function toItemFormValues(
  item: CurriculumItem | null,
  defaultTrackId?: string,
): CurriculumItemFormValues {
  return {
    plannedSemester: item?.plannedSemester,
    blockSymbol: item?.blockSymbol,
    isElective: item?.isElective ?? false,
    trackId: item ? (item.track?.id ?? undefined) : defaultTrackId,
    electiveGroupId: item?.electiveGroup?.id ?? undefined,
    htDa: item?.htDa ?? false,
    tqDa: item?.tqDa ?? false,
    minStudiedScore: item?.minStudiedScore,
    minTransferScore: item?.minTransferScore,
    note: item?.note,
  };
}

// '' means "no value" for the optional text columns, so it travels as null and clears the column.
export function toItemBody(values: CurriculumItemFormValues) {
  const includeGroup =
    values.electiveGroupId !== undefined || values.isElective;
  return {
    plannedSemester: values.plannedSemester as number,
    blockSymbol: blankToNull(values.blockSymbol),
    isElective: values.isElective,
    trackId: values.trackId ?? null,
    ...(includeGroup
      ? {
          electiveGroupId: values.isElective
            ? (values.electiveGroupId ?? null)
            : null,
        }
      : {}),
    htDa: values.htDa,
    tqDa: values.tqDa,
    minStudiedScore: blankToNull(values.minStudiedScore),
    minTransferScore: blankToNull(values.minTransferScore),
    note: blankToNull(values.note),
  };
}

const semesterOptions = (count: number) =>
  Array.from({ length: count }, (_unused, index) => ({
    value: index + 1,
    label: `Học kỳ ${index + 1}`,
  }));

function excludedCourseIds(
  items: CurriculumItem[],
  targetTrackId: string | null,
) {
  return items
    .filter(
      ({ track }) =>
        targetTrackId === null || track === null || track.id === targetTrackId,
    )
    .map(({ course }) => course.id);
}

export function CurriculumItemModal({
  curriculum,
  item,
  defaultTrackId,
  onClose,
}: CurriculumItemModalProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<CurriculumItemFormValues>();
  const watchedTrackId = Form.useWatch('trackId', form);
  const watchedIsElective = Form.useWatch('isElective', form);
  const watchedGroupId = Form.useWatch('electiveGroupId', form);
  const trackId =
    watchedTrackId === undefined
      ? item
        ? (item.track?.id ?? null)
        : (defaultTrackId ?? null)
      : (watchedTrackId ?? null);
  const isElective =
    watchedIsElective === undefined
      ? (item?.isElective ?? false)
      : Boolean(watchedIsElective);
  const effectiveGroupId =
    watchedGroupId === undefined
      ? (item?.electiveGroup?.id ?? null)
      : (watchedGroupId ?? null);
  const create = useCreateItem(curriculum.version.id);
  const update = useUpdateItem(curriculum.version.id);
  const pending = create.isPending || update.isPending;
  const trackOptions = curriculum.tracks.map((track) => ({
    value: track.id,
    label: `${track.trackCode} — ${track.trackName}`,
  }));
  const groupsForTrack = (targetTrackId: string | null) =>
    curriculum.electiveGroups.filter(
      (group) => (group.trackId ?? null) === targetTrackId,
    );
  const matchingGroups = groupsForTrack(trackId);
  const electiveGroupOptions = matchingGroups.map((group) => {
    const req = [
      group.minCredits ? `${group.minCredits} TC` : null,
      group.minCourses ? `${group.minCourses} HP` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      value: group.id,
      label: req
        ? `${group.groupCode} — ${group.groupName} (${req})`
        : `${group.groupCode} — ${group.groupName}`,
    };
  });
  const lockKindToElective = Boolean(item?.electiveGroup && effectiveGroupId);

  const submit = (values: CurriculumItemFormValues) => {
    const body = toItemBody(values);
    const options = {
      onSuccess: () => {
        void message.success(
          item ? 'Đã lưu học phần trong khung' : 'Đã thêm học phần vào khung',
        );
        onClose();
      },
      onError: (reason: unknown) => {
        if (!applyFieldErrors(form, reason))
          void message.error(errorMessage(reason, 'Không lưu được học phần.'));
      },
    };
    if (item) update.mutate({ itemId: item.id, body }, options);
    else
      create.mutate({ courseId: values.courseId as string, ...body }, options);
  };

  return (
    <Modal
      open
      centered
      width={620}
      title={item ? `Sửa ${item.course.courseCode}` : 'Thêm học phần vào khung'}
      okText="Lưu"
      cancelText="Hủy"
      closable={!pending}
      keyboard={!pending}
      mask={{ closable: !pending }}
      cancelButtonProps={{ disabled: pending }}
      onCancel={() => {
        if (!pending) onClose();
      }}
      onOk={() => form.submit()}
      confirmLoading={pending}
      destroyOnHidden
      styles={{
        body: {
          maxHeight: 'calc(100vh - 200px)',
          overflowY: 'auto',
          overflowX: 'hidden',
          paddingInlineEnd: 4,
        },
      }}
    >
      <Form<CurriculumItemFormValues>
        form={form}
        layout="vertical"
        initialValues={toItemFormValues(item, defaultTrackId)}
        onFinish={submit}
      >
        {item ? (
          <Form.Item label="Học phần">
            <Typography.Text>
              {item.course.courseCode} — {item.course.courseName}
            </Typography.Text>
          </Form.Item>
        ) : (
          <Form.Item
            name="courseId"
            label="Học phần"
            rules={[{ required: true, message: 'Chọn học phần.' }]}
          >
            <CourseSelect
              excludeIds={excludedCourseIds(curriculum.items, trackId)}
              allCatalog
            />
          </Form.Item>
        )}
        <Row gutter={16}>
          <Col xs={24} sm={10}>
            <Form.Item
              name="plannedSemester"
              label="Học kỳ"
              rules={[{ required: true, message: 'Chọn học kỳ.' }]}
            >
              <Select
                options={semesterOptions(curriculum.version.semesterCount)}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={14}>
            <Form.Item name="trackId" label="Định hướng chuyên sâu">
              <Select
                allowClear
                placeholder="Khung chung (tất cả định hướng)"
                options={trackOptions}
                onChange={(nextTrackId: string | undefined) => {
                  const normalized = nextTrackId ?? null;
                  const courseId = form.getFieldValue('courseId');
                  if (
                    courseId &&
                    excludedCourseIds(curriculum.items, normalized).includes(
                      courseId,
                    )
                  ) {
                    form.setFieldValue('courseId', undefined);
                  }
                  const currentElective = Boolean(
                    form.getFieldValue('isElective'),
                  );
                  const currentGroupId = form.getFieldValue(
                    'electiveGroupId',
                  ) as string | null | undefined;
                  const nextGroups = groupsForTrack(normalized);
                  const stillValid = nextGroups.some(
                    (g) => g.id === currentGroupId,
                  );
                  if (currentElective && !stillValid) {
                    form.setFieldValue(
                      'electiveGroupId',
                      nextGroups.length === 1 ? nextGroups[0]!.id : null,
                    );
                  } else if (!currentElective && currentGroupId) {
                    form.setFieldValue('electiveGroupId', null);
                  }
                }}
              />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="blockSymbol"
              label="Khối kiến thức"
              rules={[
                {
                  max: CURRICULUM_FORM_LIMITS.BLOCK_SYMBOL_MAX,
                  message: `Ký hiệu tối đa ${CURRICULUM_FORM_LIMITS.BLOCK_SYMBOL_MAX} ký tự.`,
                },
              ]}
            >
              <AutoComplete
                allowClear
                options={curriculum.knowledgeBlocks.map((block) => ({
                  value: block.blockCode,
                  label: `${block.blockCode} — ${block.blockName}`,
                }))}
                filterOption={(input, option) =>
                  String(option?.label ?? option?.value ?? '')
                    .toLocaleLowerCase('vi')
                    .includes(input.toLocaleLowerCase('vi'))
                }
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="isElective"
              label="Loại"
              extra={
                lockKindToElective &&
                'Gỡ khỏi nhóm tự chọn trước khi đổi thành bắt buộc.'
              }
            >
              <Radio.Group
                disabled={lockKindToElective}
                onChange={(event) => {
                  const nextIsElective = Boolean(event.target.value);
                  if (nextIsElective) {
                    const currentGroupId = form.getFieldValue(
                      'electiveGroupId',
                    ) as string | null | undefined;
                    const candidates = groupsForTrack(
                      (form.getFieldValue('trackId') as
                        | string
                        | null
                        | undefined) ?? null,
                    );
                    if (
                      (!currentGroupId ||
                        !candidates.some((g) => g.id === currentGroupId)) &&
                      candidates.length === 1
                    ) {
                      form.setFieldValue('electiveGroupId', candidates[0]!.id);
                    }
                  } else {
                    form.setFieldValue('electiveGroupId', null);
                  }
                }}
                options={[
                  { value: false, label: ELECTIVE_KIND_LABELS.compulsory },
                  { value: true, label: ELECTIVE_KIND_LABELS.elective },
                ]}
              />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item
          name="electiveGroupId"
          label="Nhóm tự chọn"
          hidden={!isElective}
          extra={
            matchingGroups.length === 0
              ? 'Chưa có nhóm tự chọn nào cho phạm vi này. Có thể lưu trước rồi tạo nhóm ở tab Nhóm tự chọn.'
              : matchingGroups.length === 1
                ? 'Hệ thống tự gợi ý nhóm duy nhất thuộc phạm vi đang chọn; có thể xóa nếu chưa muốn gán.'
                : 'Chọn nhóm tự chọn cùng phạm vi (Khung chung hoặc cùng định hướng).'
          }
        >
          <Select
            allowClear
            placeholder={
              matchingGroups.length > 0
                ? 'Chọn nhóm tự chọn'
                : 'Chưa có nhóm tự chọn phù hợp'
            }
            disabled={matchingGroups.length === 0}
            options={electiveGroupOptions}
            onClear={() => form.setFieldValue('electiveGroupId', null)}
          />
        </Form.Item>
        <Flex wrap gap={16} style={{ minWidth: 0 }}>
          <Form.Item
            name="htDa"
            valuePropName="checked"
            style={{ minWidth: 0, marginBottom: 12 }}
          >
            <Checkbox>
              <Tooltip title="Học phần phải học trước khi đăng ký Đồ án tốt nghiệp">
                <span>Học trước Đồ án TN ({HT_DA_LABEL})</span>
              </Tooltip>
            </Checkbox>
          </Form.Item>
          <Form.Item
            name="tqDa"
            valuePropName="checked"
            style={{ minWidth: 0, marginBottom: 12 }}
          >
            <Checkbox>
              <Tooltip title="Học phần phải hoàn thành (đạt) trước khi đăng ký Đồ án tốt nghiệp">
                <span>Tiên quyết Đồ án TN ({TQ_DA_LABEL})</span>
              </Tooltip>
            </Checkbox>
          </Form.Item>
        </Flex>
        <Flex wrap gap={16} align="flex-start" style={{ minWidth: 0 }}>
          <Form.Item
            name="minStudiedScore"
            label="Điểm học"
            rules={CURRICULUM_SCORE_RULES}
            style={{ flex: '1 1 200px', minWidth: 0 }}
          >
            <Input inputMode="decimal" placeholder="Ví dụ: 4.0" />
          </Form.Item>
          <Form.Item
            name="minTransferScore"
            label="Điểm chuyển"
            rules={CURRICULUM_SCORE_RULES}
            style={{ flex: '1 1 200px', minWidth: 0 }}
          >
            <Input inputMode="decimal" placeholder="Ví dụ: 5.5" />
          </Form.Item>
        </Flex>
        <Form.Item
          name="note"
          label="Ghi chú"
          rules={[
            {
              max: CURRICULUM_FORM_LIMITS.NOTE_MAX,
              message: `Ghi chú tối đa ${CURRICULUM_FORM_LIMITS.NOTE_MAX} ký tự.`,
            },
          ]}
        >
          <Input.TextArea rows={2} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
