import { ApiProperty } from '@nestjs/swagger';
import type {
  Prisma,
  ProgramVersionStatus,
} from '../../generated/prisma/client.js';
export class SupersedingVersionDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true }) versionNumber!: string | null;
}
export const CORRECTED_BY = {
  select: { id: true, versionNumber: true, status: true },
} as const;

type VersionLink = {
  programVersion: {
    id: string;
    correctedBy:
      (SupersedingVersionDto & { status: ProgramVersionStatus }) | null;
  };
};

// Follow issued corrections in batches. Multiple cohorts often share the same original.
export async function latestCorrections(
  tx: Prisma.TransactionClient,
  links: VersionLink[],
) {
  const successors = new Map<string, SupersedingVersionDto>();
  let pending = links.map((row) => row.programVersion);
  const seen = new Set<string>();
  while (pending.length) {
    const ids = new Set<string>();
    for (const { id, correctedBy } of pending) {
      seen.add(id);
      if (!correctedBy || correctedBy.status === 'DRAFT') continue;
      successors.set(id, {
        id: correctedBy.id,
        versionNumber: correctedBy.versionNumber,
      });
      ids.add(correctedBy.id);
    }
    const missing = [...ids].filter((id) => !seen.has(id));
    if (!missing.length) break;
    pending = await tx.programVersion.findMany({
      where: { id: { in: missing } },
      select: { id: true, correctedBy: CORRECTED_BY },
    });
  }
  for (const [id, first] of successors) {
    const path = new Set([id]);
    let last = first;
    while (!path.has(last.id)) {
      path.add(last.id);
      const next = successors.get(last.id);
      if (!next) break;
      last = next;
    }
    successors.set(id, last);
  }
  return successors;
}
