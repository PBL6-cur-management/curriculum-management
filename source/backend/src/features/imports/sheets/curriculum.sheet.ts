import { CourseRelationType } from '../../../generated/prisma/client.js';
import type { SheetSpec } from './sheet-spec.js';

export const CURRICULUM_SHEET = {
  sheetName: 'Khung chương trình',
  headerFields: [
    { key: 'programCode', label: 'Mã chương trình' },
    { key: 'programName', label: 'Tên CTĐT' },
    { key: 'semesterCount', label: 'Số học kỳ' },
    { key: 'totalCredits', label: 'Tổng TC' },
    { key: 'compulsoryCredits', label: 'TC bắt buộc' },
    { key: 'electiveCredits', label: 'TC tự chọn' },
    { key: 'majorCode', label: 'Mã ngành' },
  ],
  columns: [
    {
      key: 'sequence',
      label: 'TT',
      required: false,
      ignoredOnRead: true,
      width: 6,
    },
    { key: 'blockSymbol', label: 'Ký hiệu', required: false, width: 10 },
    { key: 'courseCode', label: 'Mã HP', required: true, width: 12 },
    { key: 'courseName', label: 'Tên học phần', required: true, width: 40 },
    { key: 'credits', label: 'Số tín chỉ', required: true, width: 10 },
    { key: 'plannedSemester', label: 'Học kỳ', required: true, width: 8 },
    { key: 'isElective', label: 'Tự chọn', required: true, width: 9 },
    { key: 'htDa', label: 'HT ĐA', required: true, width: 8 },
    { key: 'tqDa', label: 'TQ ĐA', required: true, width: 8 },
    { key: 'minStudiedScore', label: 'Điểm học', required: false, width: 9 },
    {
      key: 'minTransferScore',
      label: 'Điểm chuyển',
      required: false,
      width: 11,
    },
    {
      key: 'registrable',
      label: 'Đăng ký được?',
      required: false,
      ignoredOnRead: true,
      width: 12,
    },
    {
      key: 'priorCourses',
      label: 'HP cần học trước',
      required: true,
      width: 30,
    },
    { key: 'corequisites', label: 'HP song hành', required: true, width: 30 },
    {
      key: 'prerequisites',
      label: 'Cần HP tiên quyết',
      required: true,
      width: 30,
    },
    { key: 'note', label: 'Ghi chú', required: true, width: 30 },
    { key: 'trackCode', label: 'Mã định hướng', required: false, width: 18 },
    { key: 'isCore', label: 'Bắt buộc lõi', required: false, width: 14 },
    {
      key: 'electiveGroupCode',
      label: 'Mã nhóm tự chọn',
      required: false,
      width: 20,
    },
  ],
} as const satisfies SheetSpec;
export type CurriculumColumnKey =
  (typeof CURRICULUM_SHEET.columns)[number]['key'];
export type ProgramHeaderKey =
  (typeof CURRICULUM_SHEET.headerFields)[number]['key'];
export const REQUISITE_COLUMNS = [
  { key: 'priorCourses', relationType: CourseRelationType.PRIOR },
  { key: 'corequisites', relationType: CourseRelationType.COREQUISITE },
  { key: 'prerequisites', relationType: CourseRelationType.PREREQUISITE },
] as const satisfies readonly {
  key: CurriculumColumnKey;
  relationType: CourseRelationType;
}[];
export const SHEET_TRUE_VALUES: readonly string[] = ['x', '1', 'true', 'có'];
export const SHEET_TRUE_MARK = 'x';
export const REQUISITE_EXPORT_SEPARATOR = '\n';
export const REQUISITE_EXPORT_NAME_SEPARATOR = ' – ';
export const NO_THRESHOLD = 'không ngưỡng';

// New exports put one entry on each line and quote names containing delimiters.
// Older sheets may mix named and bare codes. After a name, a bare token
// could also be part of that name, so resolve it against the course catalog.
export function parseRequisites(
  value: string,
  catalog?: ReadonlyMap<string, unknown>,
) {
  const result: { code: string; threshold: string | null | undefined }[] = [];
  for (const line of value.split(/\r?\n/)) {
    let inName = false;
    const text = line.replace(/"(?:\\.|[^"\\])*"/g, '""');
    for (const part of text.split(/[;,]/)) {
      if (!part.trim()) continue;
      const [entry, name] = part.trim().split(/\s*–\s*|\s+-\s+/, 2);
      const match =
        /^([^\s(]+)(?:\s*\((?:>=|≥)\s*([^)]*)\)|\s*\((không ngưỡng)\))?$/i.exec(
          entry.trim(),
        );
      const code = (match?.[1] ?? entry.trim()).toUpperCase();
      if (
        inName &&
        name === undefined &&
        (!match || (catalog && !catalog.has(code)))
      )
        continue;
      result.push({ code, threshold: match?.[3] ? null : match?.[2]?.trim() });
      inName = name !== undefined;
    }
  }
  return result;
}

export function itemKey({
  trackId,
  courseId,
}: {
  trackId: string | null;
  courseId: string;
}) {
  return trackId ? `${trackId}:${courseId}` : courseId;
}
