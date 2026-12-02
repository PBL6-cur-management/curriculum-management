import { ProgramVersionStatus } from '../../generated/prisma/client.js';

const versionCollator = new Intl.Collator('en', { numeric: true });

const STATUS_RANK: Record<ProgramVersionStatus, number> = {
  [ProgramVersionStatus.DRAFT]: 0,
  [ProgramVersionStatus.PENDING]: 1,
  [ProgramVersionStatus.ACTIVE]: 2,
  [ProgramVersionStatus.HISTORICAL]: 3,
};

export interface SortableProgramVersion {
  id: string;
  versionNumber: string | null;
  status: ProgramVersionStatus;
}

/**
 * Sorts program versions newest-first:
 * 1. Unnumbered DRAFTs first.
 * 2. Semantic/numeric `versionNumber` descending (e.g., 14.0 → 13.0 → ... → 2.0 → 1.0).
 * 3. Status rank (`DRAFT` → `PENDING` → `ACTIVE` → `HISTORICAL`), then `id` descending.
 */
export function compareProgramVersionsDesc(
  a: SortableProgramVersion,
  b: SortableProgramVersion,
): number {
  const aUnnumbered = a.versionNumber === null;
  const bUnnumbered = b.versionNumber === null;
  if (aUnnumbered !== bUnnumbered) return aUnnumbered ? -1 : 1;
  if (a.versionNumber !== null && b.versionNumber !== null) {
    const byNumber = versionCollator.compare(b.versionNumber, a.versionNumber);
    if (byNumber !== 0) return byNumber;
  }
  const byStatus = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (byStatus !== 0) return byStatus;
  return b.id.localeCompare(a.id);
}

export function sortProgramVersionsDesc<T extends SortableProgramVersion>(
  versions: readonly T[],
): T[] {
  return [...versions].sort(compareProgramVersionsDesc);
}
