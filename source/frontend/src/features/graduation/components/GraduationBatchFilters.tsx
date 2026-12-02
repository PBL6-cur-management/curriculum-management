import { Flex, Form, Select } from 'antd';
import { SemesterSelect } from '../../../shared/releases/SemesterSelect';
import type { GraduationBatchFilter } from '../schema/graduation';
import {
  useGraduationCohorts,
  useGraduationPrograms,
  useGraduationSemesters,
} from '../hooks/useGraduation';
import { GraduationError } from './GraduationError';

const FILTER_STYLE = {
  flex: '1 1 200px',
  minWidth: 'min(200px, 100%)',
  marginBottom: 0,
};

interface GraduationBatchFiltersProps {
  onChange: (filters: GraduationBatchFilter) => void;
  requireProgram: boolean;
}
export function GraduationBatchFilters({
  onChange,
  requireProgram,
}: GraduationBatchFiltersProps) {
  const [form] = Form.useForm<GraduationBatchFilter>();
  const semesterId = Form.useWatch('semesterId', form) ?? '';
  const semesters = useGraduationSemesters();
  const programs = useGraduationPrograms(semesterId);
  const cohorts = useGraduationCohorts();
  return (
    <Form
      form={form}
      layout="vertical"
      onValuesChange={(
        changed: Partial<GraduationBatchFilter>,
        values: GraduationBatchFilter,
      ) => {
        const next = { ...values };
        if ('semesterId' in changed) {
          next.programId = undefined;
          form.setFieldValue('programId', undefined);
        }
        onChange({
          semesterId: next.semesterId ?? '',
          ...(next.programId ? { programId: next.programId } : {}),
          ...(next.cohortId ? { cohortId: next.cohortId } : {}),
        });
      }}
    >
      <Flex vertical gap="small">
        <Flex gap="middle" wrap>
          <Form.Item
            name="semesterId"
            label="Học kỳ xét"
            style={FILTER_STYLE}
            rules={[
              { required: true, message: 'Chọn học kỳ để lập danh sách xét.' },
            ]}
          >
            <SemesterSelect popupMatchSelectWidth={false} />
          </Form.Item>
          <Form.Item
            name="programId"
            label="Chương trình"
            style={{ ...FILTER_STYLE, flex: '2 1 280px', minWidth: 'min(280px, 100%)' }}
            dependencies={['cohortId']}
            rules={[
              {
                validator: (_, value) =>
                  value || (!requireProgram && form.getFieldValue('cohortId'))
                    ? Promise.resolve()
                    : Promise.reject(
                        new Error(
                          requireProgram
                            ? 'Chọn chương trình phụ trách để xét hàng loạt.'
                            : 'Chọn ít nhất một chương trình hoặc khóa tuyển sinh.',
                        ),
                      ),
              },
            ]}
          >
            <Select
              popupMatchSelectWidth={false}
              allowClear
              aria-label="Chương trình"
              placeholder={
                requireProgram
                  ? 'Chọn chương trình phụ trách'
                  : 'Tất cả chương trình trong phạm vi'
              }
              disabled={!semesterId}
              loading={programs.isFetching}
              options={programs.data?.map((program) => ({
                value: program.id,
                label: `${program.programCode} — ${program.programName}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="cohortId" label="Khóa" style={FILTER_STYLE}>
            <Select
              popupMatchSelectWidth={false}
              allowClear
              aria-label="Khóa"
              placeholder="Tất cả khóa"
              loading={cohorts.isPending}
              options={cohorts.data?.map((cohort) => ({
                value: cohort.id,
                label: cohort.cohortCode,
              }))}
            />
          </Form.Item>
        </Flex>
        {[semesters, programs, cohorts].map(
          (query, index) =>
            query.isError && (
              <GraduationError
                key={index}
                error={query.error}
                onRetry={() => void query.refetch()}
              />
            ),
        )}
      </Flex>
    </Form>
  );
}
