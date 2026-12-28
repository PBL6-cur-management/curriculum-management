import type { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import type { RequestCore } from './request-visibility.js';
import type { BlockingIssueDto } from './submit-preview.dto.js';

type Db = PrismaService | Prisma.TransactionClient;

// Syllabus grade-formula completeness is advisory and must not block submitting change requests.
export async function assessmentBlockers(
  _db: Db,
  _request: RequestCore,
  _lock: boolean,
): Promise<BlockingIssueDto[]> {
  return [];
}
