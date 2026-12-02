import type { Rule } from 'antd/es/form';
import {
  DEGREE_GROUP_PREFIX,
  DEGREE_GROUP_SHORT_LABELS,
} from '../constants/majorLabels';

export const MAJOR_CODE_MAX = 20;
export const MAJOR_NAME_MAX = 200;

export function buildMajorCodeRules(isEditing: boolean): Rule[] {
  return [
    {
      max: MAJOR_CODE_MAX,
      message: `Mã ngành tối đa ${MAJOR_CODE_MAX} ký tự.`,
    },
    ({ getFieldValue }) => ({
      validator(_, value: unknown) {
        if (isEditing) return Promise.resolve();
        const code = typeof value === 'string' ? value.trim() : '';
        const degreeGroup = getFieldValue('degreeGroup') as
          | string
          | null
          | undefined;
        if (!code) {
          if (degreeGroup && DEGREE_GROUP_PREFIX[degreeGroup]) {
            return Promise.resolve();
          }
          return Promise.reject(
            new Error(
              'Nhập mã ngành hoặc chọn bậc đào tạo để hệ thống tự sinh mã.',
            ),
          );
        }
        if (degreeGroup) {
          const expectedPrefix = DEGREE_GROUP_PREFIX[degreeGroup];
          if (expectedPrefix && !code.startsWith(expectedPrefix)) {
            const label = DEGREE_GROUP_SHORT_LABELS[degreeGroup] ?? degreeGroup;
            return Promise.reject(
              new Error(
                `Mã ngành bậc ${label} phải bắt đầu bằng "${expectedPrefix}" (${expectedPrefix}xxxxxx).`,
              ),
            );
          }
        }
        return Promise.resolve();
      },
    }),
  ];
}

export function buildDegreeGroupRules(editingMajorCode?: string): Rule[] {
  if (!editingMajorCode) return [];
  return [
    {
      validator(_, value: unknown) {
        const degreeGroup = typeof value === 'string' ? value : '';
        const expectedPrefix = DEGREE_GROUP_PREFIX[degreeGroup];
        if (expectedPrefix && !editingMajorCode.startsWith(expectedPrefix)) {
          const label = DEGREE_GROUP_SHORT_LABELS[degreeGroup] ?? degreeGroup;
          return Promise.reject(
            new Error(
              `Mã ngành ${editingMajorCode} không khớp bậc ${label} (phải bắt đầu bằng "${expectedPrefix}").`,
            ),
          );
        }
        return Promise.resolve();
      },
    },
  ];
}

export const MAJOR_NAME_RULES: Rule[] = [
  { required: true, whitespace: true, message: 'Nhập tên ngành.' },
  {
    max: MAJOR_NAME_MAX,
    message: `Tên ngành tối đa ${MAJOR_NAME_MAX} ký tự.`,
  },
];
