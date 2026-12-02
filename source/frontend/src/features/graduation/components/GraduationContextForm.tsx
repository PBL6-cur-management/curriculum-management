import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Col, Form, Row, Select } from 'antd';
import { SemesterSelect } from '../../../shared/releases/SemesterSelect';
import { fetchStudent, fetchStudents } from '../../students/api/students';
import { currentSemester } from '../../students/constants/currentSemester';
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
  const [resolvingStudent, setResolvingStudent] = useState(false);
  const query = useDebouncedGraduationSearch(search);
  const semesters = useGraduationSemesters();

  // Auto-default to the current active semester (e.g. 2610) when no semester is specified in URL.
  const defaultSemId = currentSemester(semesters.data ?? [])?.id ?? '';
  const effectiveSemesterId = draft.semesterId || defaultSemId;

  useEffect(() => {
    if (!draft.semesterId && defaultSemId) {
      form.setFieldValue('semesterId', defaultSemId);
      setDraft((prev) =>
        prev.semesterId ? prev : { ...prev, semesterId: defaultSemId },
      );
    }
  }, [draft.semesterId, defaultSemId, form]);

  const programs = useGraduationPrograms(effectiveSemesterId);
  const hasScopedRoster = Boolean(draft.programId && effectiveSemesterId);

  const scopedStudents = useGraduationStudents(
    hasScopedRoster
      ? {
          programId: draft.programId!,
          semesterId: effectiveSemesterId,
          q: query,
          page: 1,
          pageSize: GRADUATION_UI.OPTION_PAGE_SIZE,
        }
      : null,
  );

  // When no program is picked yet, let staff search directly across all students and auto-fill Program!
  const globalStudents = useQuery({
    queryKey: ['graduation', 'global-students', query],
    queryFn: () =>
      fetchStudents({
        q: query || undefined,
        page: 1,
        pageSize: 30,
      }),
    enabled: !hasScopedRoster,
    staleTime: 15_000,
  });

  const studentOptions = hasScopedRoster
    ? (scopedStudents.data?.items ?? []).map((student) => ({
        value: student.id,
        label: `${student.studentCode} — ${student.fullName}`,
      }))
    : (globalStudents.data?.items ?? []).map((student) => ({
        value: student.id,
        label: `${student.studentCode} — ${student.fullName} (${student.cohort.cohortCode})`,
      }));

  const studentLoading =
    resolvingStudent ||
    (hasScopedRoster ? scopedStudents.isFetching : globalStudents.isFetching);

  async function autoFillProgramForStudent(
    studentId: string,
    semesterId: string,
  ) {
    if (!studentId || !semesterId) return;
    setResolvingStudent(true);
    try {
      const detail = await fetchStudent(studentId, { semesterId });
      const activeEnrollment =
        detail.enrollments.find((e) => !e.untilSemester) ??
        detail.enrollments[0];
      if (activeEnrollment?.program.id) {
        const next: GraduationLookup = {
          studentId,
          semesterId,
          programId: activeEnrollment.program.id,
        };
        form.setFieldsValue(next);
        setDraft(next);
      }
    } catch {
      // Leave program selectable manually if detail fetch fails.
    } finally {
      setResolvingStudent(false);
    }
  }

  function change(
    changed: Partial<GraduationLookup>,
    values: GraduationLookup,
  ) {
    const next = { ...values };
    if ('semesterId' in changed) {
      // Keep student/program if still valid, or clear student if program cleared.
      if (!next.semesterId) {
        next.programId = '';
        next.studentId = '';
      }
    }
    if ('programId' in changed && !('studentId' in changed)) {
      next.studentId = '';
    }
    form.setFieldsValue(next);
    setDraft(next);
    setSearch('');
    onChange(null);

    if ('studentId' in changed && changed.studentId && !next.programId) {
      const targetSem = next.semesterId || defaultSemId;
      if (targetSem) {
        if (!next.semesterId) {
          form.setFieldValue('semesterId', targetSem);
          setDraft((prev) => ({ ...prev, semesterId: targetSem }));
        }
        void autoFillProgramForStudent(changed.studentId, targetSem);
      }
    }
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
        <Col xs={24} lg={9}>
          <Form.Item
            name="studentId"
            label="Sinh viên"
            rules={[
              {
                required: true,
                message: 'Chọn sinh viên cần xét tốt nghiệp.',
              },
            ]}
          >
            <Select
              popupMatchSelectWidth={false}
              allowClear
              aria-label="Sinh viên"
              placeholder="Gõ MSSV hoặc họ tên để tìm sinh viên..."
              showSearch={{
                filterOption: false,
                onSearch: setSearch,
              }}
              loading={studentLoading}
              options={studentOptions}
              labelRender={({ label }) => label ?? 'Sinh viên từ hồ sơ đã chọn'}
              notFoundContent="Không tìm thấy sinh viên phù hợp"
            />
          </Form.Item>
        </Col>
        <Col xs={24} lg={9}>
          <Form.Item
            name="programId"
            label="Chương trình (tự điền theo SV)"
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
              placeholder="Tự điền khi chọn sinh viên (hoặc chọn thủ công)"
              disabled={!effectiveSemesterId}
              loading={programs.isFetching || resolvingStudent}
              options={programs.data?.map((program) => ({
                value: program.id,
                label: `${program.programCode} — ${program.programName}`,
              }))}
            />
          </Form.Item>
        </Col>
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
      </Row>
      {[semesters, programs, scopedStudents].map(
        (response, index) =>
          response.isError && (
            <GraduationError
              key={index}
              error={response.error}
              onRetry={() => void response.refetch()}
            />
          ),
      )}
      {!draft.studentId && (
        <Alert
          type="info"
          showIcon
          title="Chỉ cần gõ MSSV hoặc họ tên sinh viên — hệ thống sẽ tự điền học kỳ hiện hành và chương trình đào tạo của sinh viên."
        />
      )}
      <Button
        type="primary"
        htmlType="submit"
        loading={resolvingStudent}
        style={{ marginTop: 16 }}
      >
        Xem kết quả
      </Button>
    </Form>
  );
}
