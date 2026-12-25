import { generatePath } from 'react-router';
import { ROUTES } from '../../../routes';
import { VERSION_ID_PARAM } from '../../../shared/releases/versionParams';
import type { Curriculum } from '../api/curriculum';

// Released and pending program versions pin specific syllabus revisions;
// carry versionId so opening a syllabus shows the pinned revision instead of the latest draft/current one.
export function curriculumSyllabusTo(
  courseId: string,
  version: Pick<Curriculum['version'], 'id' | 'status'>,
): string {
  const base = generatePath(ROUTES.syllabus, { courseId });
  if (version.status === 'DRAFT') return base;
  return `${base}?${new URLSearchParams({ [VERSION_ID_PARAM]: version.id })}`;
}
