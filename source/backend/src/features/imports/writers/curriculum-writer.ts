import type { Prisma } from '../../../generated/prisma/client.js';
import { itemKey } from '../sheets/curriculum.sheet.js';
import type {
  CurriculumPlan,
  CurriculumPlanRow,
} from '../validation/curriculum-validator.js';

function itemData(
  row: CurriculumPlanRow,
): Omit<Prisma.CurriculumItemCreateManyInput, 'versionId'> {
  return {
    courseId: row.courseId,
    trackId: row.trackId,
    isCore: row.isCore,
    plannedSemester: row.plannedSemester,
    sortOrder: row.sortOrder,
    blockSymbol: row.blockSymbol,
    isElective: row.isElective,
    electiveGroupId: row.electiveGroupId,
    htDa: row.htDa,
    tqDa: row.tqDa,
    minStudiedScore: row.minStudiedScore,
    minTransferScore: row.minTransferScore,
    note: row.note,
  };
}
export async function writeCurriculum(
  tx: Prisma.TransactionClient,
  versionId: string,
  plan: CurriculumPlan,
): Promise<void> {
  if (plan.removedItemIds.length)
    await tx.curriculumItem.deleteMany({
      where: { versionId, id: { in: plan.removedItemIds } },
    });
  const ids = new Map<string, string>();
  for (const row of plan.rows)
    if (row.existingItemId) {
      await tx.curriculumItem.update({
        where: { id: row.existingItemId, versionId },
        data: itemData(row),
      });
      ids.set(itemKey(row), row.existingItemId);
    }
  const newRows = plan.rows.filter((row) => !row.existingItemId);
  if (newRows.length) {
    const created = await tx.curriculumItem.createManyAndReturn({
      data: newRows.map((row) => ({ ...itemData(row), versionId })),
      select: { id: true, courseId: true, trackId: true },
    });
    for (const row of created) ids.set(itemKey(row), row.id);
  }
  if (!ids.size) return;
  await tx.curriculumRequisite.deleteMany({
    where: { itemId: { in: [...ids.values()] } },
  });
  const requisites = plan.rows.flatMap((row) =>
    row.requisites.map((requisite) => ({
      ...requisite,
      itemId: ids.get(itemKey(row))!,
    })),
  );
  if (requisites.length)
    await tx.curriculumRequisite.createMany({ data: requisites });
}
