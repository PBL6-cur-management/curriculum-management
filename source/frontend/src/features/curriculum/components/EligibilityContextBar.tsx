import { Button, Flex, Typography } from 'antd';
import { palette, radius } from '../../../shared/design-system/tokens';
import { SemesterSelect } from '../../../shared/releases/SemesterSelect';
import { ELIGIBILITY_HELP } from '../../../shared/registration-eligibility/eligibilityLabels';
import { EligibilityStudentSelect } from './EligibilityStudentSelect';

export function EligibilityContextBar({
  programId,
  semesterId,
  studentId,
  onSemesterChange,
  onStudentChange,
  onRecompute,
  computing,
}: {
  programId: string;
  semesterId: string;
  studentId?: string;
  onSemesterChange: (id: string) => void;
  onStudentChange: (id: string | undefined) => void;
  onRecompute?: () => void;
  computing?: boolean;
}) {
  return (
    <section
      aria-label="Ngữ cảnh xét điều kiện đăng ký"
      style={{
        background: palette.slate50,
        border: `1px solid ${palette.slate200}`,
        borderRadius: radius.md,
        padding: '10px 14px',
      }}
    >
      <Flex vertical gap={6}>
        <Flex wrap align="center" gap={10}>
          <Flex align="center" gap={6}>
            <label
              htmlFor="eligibility-semester"
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: palette.slate700,
                whiteSpace: 'nowrap',
              }}
            >
              Học kỳ xét:
            </label>
            <SemesterSelect
              id="eligibility-semester"
              value={semesterId || undefined}
              onChange={onSemesterChange}
            />
          </Flex>
          <Flex align="center" gap={6} style={{ flex: '1 1 280px', minWidth: 220 }}>
            <label
              htmlFor="eligibility-student"
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: palette.slate700,
                whiteSpace: 'nowrap',
              }}
            >
              Sinh viên:
            </label>
            <EligibilityStudentSelect
              key={`${programId}:${semesterId}`}
              id="eligibility-student"
              programId={programId}
              semesterId={semesterId}
              value={studentId}
              onChange={onStudentChange}
            />
          </Flex>
          {studentId && onRecompute && (
            <Button size="small" loading={computing} onClick={onRecompute}>
              Tính lại
            </Button>
          )}
          {studentId && (
            <Button size="small" onClick={() => onStudentChange(undefined)}>
              Bỏ chọn sinh viên
            </Button>
          )}
        </Flex>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {ELIGIBILITY_HELP}
        </Typography.Text>
      </Flex>
    </section>
  );
}
