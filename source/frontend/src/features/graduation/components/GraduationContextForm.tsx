import { useState } from 'react';
import { Alert, Button, Col, Form, Row, Select } from 'antd';
import { SemesterSelect } from '../../../shared/releases/SemesterSelect';
import type { GraduationLookup } from '../schema/graduation';
import { GRADUATION_UI } from '../constants/graduationUi';
import {
  useDebouncedGraduationSearch,
  useGraduationPrograms,
  useGraduationSemesters,
  useGraduationStudents,
} from '../hooks/useGraduation';
import { GraduationError } from './GraduationError';

interface GraduationContextFormProps {
  value: GraduationLookup | null;
  onChange: (lookup: GraduationLookup | null) => void;
  onSubmit: (lookup: GraduationLookup) => void;
}
export function GraduationContextForm({
  value,
  onChange,
  onSubmit,
}: GraduationContextFormProps) {
  const [form] = Form.useForm<GraduationLookup>();
  const [draft, setDraft] = useState<Partial<GraduationLookup>>(value ?? {});
  const [search, setSearch] = useState('');
  const query = useDebouncedGraduationSearch(search);
  const semesters = useGraduationSemesters();
  const programs = useGraduationPrograms(draft.semesterId ?? '');
  const students = useGraduationStudents(
    draft.programId && draft.semesterId
      ? {
          programId: draft.programId,
          semesterId: draft.semesterId,
          q: query,
          page: 1,
          pageSize: GRADUATION_UI.OPTION_PAGE_SIZE,
        }
      : null,
  );
  function change(
    changed: Partial<GraduationLookup>,
    values: GraduationLookup,
  ) {
    const next = { ...values };
    if ('semesterId' in changed) {
      next.programId = '';
      next.studentId = '';
    }
    if ('programId' in changed) next.studentId = '';
    form.setFieldsValue(next);
    setDraft(next);
    setSearch('');
    onChange(null);
  }
  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={value ?? {}}
      onValuesChange={change}
      onFinish={onSubmit}
    >
      <Row gutter={[16, 0]}>
        <Col xs={24} lg={6}>
          <Form.Item
            name="semesterId"
            label="Học kỳ xét"
            rules={[
              { required: true, message: 'Chọn học kỳ cần xét tốt nghiệp.' },
            ]}
          >
            <SemesterSelect popupMatchSelectWidth={false} />
          </Form.Item>
        </Col>
        <Col xs={24} lg={9}>
          <Form.Item
            name="programId"
            label="Chương trình"
            rules={[
              {
                required: true,
                message: 'Chọn chương trình cho học kỳ đã chọn.',
              },
            ]}
          >
            <Select
              popupMatchSelectWidth={false}
              allowClear
              aria-label="Chương trình"
              placeholder="Chọn chương trình"
              disabled={!draft.semesterId}
              loading={programs.isFetching}
              options={programs.data?.map((program) => ({
                value: program.id,
                label: `${program.programCode} — ${program.programName}`,
              }))}
            />
          </Form.Item>
        </Col>
        <Col xs={24} lg={9}>
          <Form.Item
            name="studentId"
            label="Sinh viên"
            rules={[
              {
                required: true,
                message:
                  'Chọn sinh viên cần xét trong chương trình và học kỳ này.',
              },
            ]}
          >
            <Select
              popupMatchSelectWidth={false}
              allowClear
              aria-label="Sinh viên"
              placeholder="Tìm mã hoặc tên sinh viên"
              showSearch={{
                filterOption: false,
                onSearch: setSearch,
              }}
              disabled={!draft.programId || !draft.semesterId}
              loading={students.isFetching}
              options={students.data?.items.map((student) => ({
                value: student.id,
                label: `${student.studentCode} — ${student.fullName}`,
              }))}
              labelRender={({ label }) => label ?? 'Sinh viên từ hồ sơ đã chọn'}
              notFoundContent="Chưa có sinh viên phù hợp trong chương trình và học kỳ này"
            />
          </Form.Item>
        </Col>
      </Row>
      {[semesters, programs, students].map(
        (response, index) =>
          response.isError && (
            <GraduationError
              key={index}
              error={response.error}
              onRetry={() => void response.refetch()}
            />
          ),
      )}
      {!draft.semesterId && (
        <Alert
          type="info"
          title="Phiên bản áp dụng được xác định theo học kỳ và hồ sơ sinh viên."
        />
      )}
      <Button type="primary" htmlType="submit" style={{ marginTop: 16 }}>
        Xem kết quả
      </Button>
    </Form>
  );
}
