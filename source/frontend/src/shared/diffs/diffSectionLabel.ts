export function diffSectionLabel(entityType: string, title: string) {
  if (title && title !== entityType) return title;
  return entityType === 'PROGRAM_TRACK'
    ? 'Chuyên ngành / Định hướng'
    : entityType;
}
