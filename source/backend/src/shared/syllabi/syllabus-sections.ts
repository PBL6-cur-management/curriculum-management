// Rich-text sections of a syllabus revision (Mau DCCT 2026); the editor, copier and request differ share this list.
export const SYLLABUS_SECTION_FIELDS = [
  'courseDescription',
  'englishDescription',
  'objectives',
  'studentDuties',
  'teachingMethods',
  'assessmentMethods',
  'primaryReferences',
  'references',
  'academicEthics',
  'otherContent',
] as const;
export type SyllabusSectionField = (typeof SYLLABUS_SECTION_FIELDS)[number];
