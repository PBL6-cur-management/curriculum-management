// Grading-formula sections: the API may send them under either key (written to stay valid before the OpenAPI types are regenerated).
export const GRADING_DIFF_SECTION_KEYS: readonly string[] = [
  'ASSESSMENT_COMPONENTS',
  'GRADING_FORMULA',
];

const SECTION_LABELS: Record<string, string> = {
  PROGRAM_TRACK: 'Chuy?n ng?nh / ??nh h??ng',
  ASSESSMENT_COMPONENTS: 'C?ng th?c ?i?m / Th?nh ph?n ??nh gi?',
  GRADING_FORMULA: 'C?ng th?c ?i?m / Th?nh ph?n ??nh gi?',
};

export function diffSectionLabel(entityType: string, title: string) {
  if (title && title !== entityType) return title;
  return SECTION_LABELS[entityType] ?? entityType;
}
