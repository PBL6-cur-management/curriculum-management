import { SetMetadata } from '@nestjs/common';

// Some routes share a curriculum permission with a protected operation, e.g.
// assigning a cohort versus transferring individual students.
export const EXCLUDE_PUBLIC_DEMO_KEY = 'excludePublicDemo';
export const ExcludePublicDemo = (exclude = true) =>
  SetMetadata(EXCLUDE_PUBLIC_DEMO_KEY, exclude);
