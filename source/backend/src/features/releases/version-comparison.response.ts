import { ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { VersionComparisonDto } from './dto/version-comparison.dto.js';

// Missing pins are coverage information, not changes. Keep the existing wire
// schema name and omit each list when that version is fully pinned.
@ApiSchema({ name: 'VersionComparisonDto' })
export class VersionComparisonResponse extends VersionComparisonDto {
  @ApiPropertyOptional({
    type: [String],
    description:
      'Frozen course labels without a syllabus pin in the earlier comparison column.',
  })
  unpinnedBefore?: string[];

  @ApiPropertyOptional({
    type: [String],
    description:
      'Frozen course labels without a syllabus pin in the later comparison column.',
  })
  unpinnedAfter?: string[];
}
