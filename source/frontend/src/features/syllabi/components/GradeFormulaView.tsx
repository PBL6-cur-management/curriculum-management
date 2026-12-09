import { Alert, Flex, Table, Tag, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import type { AssessmentComponent, Syllabus } from '../api/syllabi';
import {
  CLO_WEIGHT,
  CONDITION_EXPLANATION,
  COURSE_FAILING_SCORE,
  FORMULA_COLUMN_LABELS,
  FORMULA_TAB_LABEL,
  MAPPING_TAB_LABEL,
  NOT_DECLARED,
  RULE_ONLY_NOTE,
} from '../constants/gradeFormulaLabels';
import { AssessmentCoverageAlert } from './AssessmentCoverageAlert';

interface GradeFormulaViewProps {
  syllabus: Syllabus;
}

const dash = (value: string | null) => value ?? '—';

export function GradeFormulaView({ syllabus }: GradeFormulaViewProps) {
  const formula = syllabus.gradingFormula;
  // No heading while empty: a revision without a formula reads as one line under the assessment method text.
  if (formula.components.length === 0)
    return <Typography.Text type="secondary">{NOT_DECLARED}</Typography.Text>;
  const cloCodeById = new Map(
    syllabus.clos.map((clo) => [clo.id, clo.cloCode]),
  );
  const formatMappedClos = (component: AssessmentComponent) => {
    if (component.mappings.length === 0) return '—';
    return component.mappings
      .map((mapping) => cloCodeById.get(mapping.cloId) ?? mapping.cloId)
      .join(', ');
  };
  const anyConditional = formula.components.some(
    (component) => component.isConditional,
  );
  const componentRules = formula.components.filter(
    (component) => component.isConditional || component.failingScore !== null,
  );
  const columns: TableColumnsType<AssessmentComponent> = [
    {
      title: FORMULA_COLUMN_LABELS.name,
      minWidth: 220,
      render: (_v, component) => (
        <Flex gap={6} align="center" wrap>
          <Tag>{component.componentCode}</Tag>
          <span>{component.componentName}</span>
        </Flex>
      ),
    },
    {
      title: FORMULA_COLUMN_LABELS.assessmentItem,
      minWidth: 180,
      dataIndex: 'assessmentItem',
      render: dash,
    },
    {
      title: FORMULA_COLUMN_LABELS.form,
      minWidth: 180,
      dataIndex: 'assessmentForm',
      render: dash,
    },
    {
      title: FORMULA_COLUMN_LABELS.rubricCriteria,
      minWidth: 240,
      dataIndex: 'rubricCriteria',
      render: dash,
    },
    {
      title: FORMULA_COLUMN_LABELS.itemWeight,
      dataIndex: 'itemWeight',
      onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
      width: 110,
      align: 'right',
      render: dash,
    },
    {
      title: FORMULA_COLUMN_LABELS.weight,
      dataIndex: 'weight',
      onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
      width: 110,
      align: 'right',
    },
    {
      title: 'CĐR học phần',
      onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
      width: 140,
      render: (_v, component) => formatMappedClos(component),
    },
  ];
  const weightedMappingRows = formula.components.flatMap((component) =>
    component.mappings
      .filter((mapping) => mapping.cloWeight !== null)
      .map((mapping) => ({
        key: `${component.id}:${mapping.cloId}`,
        component: component.componentCode,
        cloDetail: `${cloCodeById.get(mapping.cloId) ?? mapping.cloId} (${mapping.cloWeight}%)`,
      })),
  );
  return (
    <section>
      <Typography.Title level={5}>{FORMULA_TAB_LABEL}</Typography.Title>
      <Flex vertical gap="small">
        {syllabus.status === 'DRAFT' && (
          <AssessmentCoverageAlert warnings={formula.warnings} />
        )}
        <Table<AssessmentComponent>
          size="small"
          bordered
          rowKey="id"
          pagination={false}
          scroll={{ x: 'max-content' }}
          columns={columns}
          dataSource={[...formula.components]}
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0} colSpan={5}>
                Tổng trọng số thành phần (%)
              </Table.Summary.Cell>
              <Table.Summary.Cell index={5} align="right">
                {formula.totalWeight}
              </Table.Summary.Cell>
              <Table.Summary.Cell index={6} />
            </Table.Summary.Row>
          )}
        />
        {componentRules.length > 0 && (
          <Flex vertical gap={2}>
            {componentRules.map((component) => (
              <Typography.Text key={component.id} type="secondary">
                {component.componentCode}:{' '}
                {[
                  component.isConditional
                    ? `${FORMULA_COLUMN_LABELS.conditional}: Có — ngưỡng ${component.conditionThreshold ?? '—'}`
                    : null,
                  component.failingScore !== null
                    ? `${FORMULA_COLUMN_LABELS.failingScore}: ${component.failingScore}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Typography.Text>
            ))}
          </Flex>
        )}
        {formula.failingScore !== null && (
          <Typography.Text>
            {COURSE_FAILING_SCORE}: {formula.failingScore}.{' '}
            {CONDITION_EXPLANATION}
          </Typography.Text>
        )}
        {anyConditional && (
          <Alert type="info" showIcon title={CONDITION_EXPLANATION} />
        )}
        <Typography.Text type="secondary">{RULE_ONLY_NOTE}</Typography.Text>
        {weightedMappingRows.length > 0 && (
          <>
            <Typography.Title level={5}>{MAPPING_TAB_LABEL}</Typography.Title>
            <Table
              size="small"
              bordered
              pagination={false}
              scroll={{ x: 'max-content' }}
              dataSource={weightedMappingRows}
              columns={[
                {
                  title: 'Thành phần',
                  dataIndex: 'component',
                  width: 140,
                  onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
                },
                {
                  title: CLO_WEIGHT,
                  dataIndex: 'cloDetail',
                  minWidth: 180,
                  onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
                },
              ]}
            />
          </>
        )}
      </Flex>
    </section>
  );
}
