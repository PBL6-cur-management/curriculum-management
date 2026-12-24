import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { COMMON_ERRORS } from '../../shared/exception/error-codes.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { sanitizeRichText } from '../../shared/rich-text/sanitize-rich-text.js';
import { lockDraftForWrite, touchSyllabus } from './syllabus-access.js';
import {
  SYLLABUS_ERRORS,
  SYLLABUS_FIELD,
  SYLLABUS_LIMITS,
  WEEKLY_CONTENT_REQUIRED,
} from './syllabus.errors.js';
import {
  toWeeklyContentDto,
  WEEKLY_CONTENT_INCLUDE,
  type CreateWeeklyContentDto,
  type ReorderWeeklyContentsDto,
  type UpdateWeeklyContentDto,
  type WeeklyContentDto,
} from './weekly-content.dto.js';

const BY_ORDER = [{ sortOrder: 'asc' }, { id: 'asc' }] as const;

// The rows of a Draft's weekly table. Every write touches the parent's updatedAt ("Cập nhật lúc").
@Injectable()
export class WeeklyContentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    syllabusId: string,
    dto: CreateWeeklyContentDto,
    access: AccessContext,
  ): Promise<WeeklyContentDto> {
    return this.prisma.$transaction(async (tx) => {
      await lockDraftForWrite(tx, syllabusId, access);
      const content = requiredRichText(dto.content);
      const cloIds = dto.cloIds ?? [];
      const count = await tx.weeklyContent.count({ where: { syllabusId } });
      if (count >= SYLLABUS_LIMITS.WEEKLY_ROWS_MAX) {
        throw new AppException(SYLLABUS_ERRORS.WEEKLY_ROWS_LIMIT);
      }
      await assertClosInSyllabus(tx, syllabusId, cloIds);
      const created = await tx.weeklyContent.create({
        data: {
          syllabusId,
          weekLabel: dto.weekLabel,
          sortOrder: count + 1,
          content,
          teachingActivities: sanitizeRichText(dto.teachingActivities),
          ...(dto.assessmentRefs !== undefined && {
            assessmentRefs: dto.assessmentRefs?.trim() || null,
          }),
          cloLinks: {
            createMany: { data: cloIds.map((cloId) => ({ cloId })) },
          },
        },
        include: WEEKLY_CONTENT_INCLUDE,
      });
      await touchSyllabus(tx, syllabusId);
      return toWeeklyContentDto(created);
    });
  }

  async update(
    weeklyContentId: string,
    dto: UpdateWeeklyContentDto,
    access: AccessContext,
  ): Promise<WeeklyContentDto> {
    const row = await this.findRow(weeklyContentId);
    return this.prisma.$transaction(async (tx) => {
      await lockDraftForWrite(tx, row.syllabusId, access);
      // Only an explicit array replaces links. An empty array clears them.
      if (dto.cloIds != null) {
        await assertClosInSyllabus(tx, row.syllabusId, dto.cloIds);
        await tx.weeklyContentCLO.deleteMany({ where: { weeklyContentId } });
        await tx.weeklyContentCLO.createMany({
          data: dto.cloIds.map((cloId) => ({ weeklyContentId, cloId })),
        });
      }
      const updated = await tx.weeklyContent.update({
        where: { id: weeklyContentId },
        data: {
          ...(dto.weekLabel !== undefined && { weekLabel: dto.weekLabel }),
          ...(dto.content !== undefined && {
            content: requiredRichText(dto.content),
          }),
          ...(dto.teachingActivities !== undefined && {
            teachingActivities: sanitizeRichText(dto.teachingActivities),
          }),
          ...(dto.assessmentRefs !== undefined && {
            assessmentRefs: dto.assessmentRefs?.trim() || null,
          }),
        },
        include: WEEKLY_CONTENT_INCLUDE,
      });
      await touchSyllabus(tx, row.syllabusId);
      return toWeeklyContentDto(updated);
    });
  }

  // Following rows close the gap: the remaining rows are renumbered 1..n in their current order.
  async remove(weeklyContentId: string, access: AccessContext): Promise<void> {
    const row = await this.findRow(weeklyContentId);
    await this.prisma.$transaction(async (tx) => {
      await lockDraftForWrite(tx, row.syllabusId, access);
      await tx.weeklyContent.delete({ where: { id: weeklyContentId } });
      const rest = await tx.weeklyContent.findMany({
        where: { syllabusId: row.syllabusId },
        orderBy: [...BY_ORDER],
        select: { id: true },
      });
      for (const [index, { id }] of rest.entries()) {
        await tx.weeklyContent.update({
          where: { id },
          data: { sortOrder: index + 1 },
        });
      }
      await touchSyllabus(tx, row.syllabusId);
    });
  }

  // The list must be exactly the Draft's rows; a partial list is refused so no row loses its place silently.
  async reorder(
    syllabusId: string,
    dto: ReorderWeeklyContentsDto,
    access: AccessContext,
  ): Promise<WeeklyContentDto[]> {
    return this.prisma.$transaction(async (tx) => {
      await lockDraftForWrite(tx, syllabusId, access);
      const rows = await tx.weeklyContent.findMany({
        where: { syllabusId },
        select: { id: true },
      });
      const current = new Set(rows.map((row) => row.id));
      if (
        rows.length !== dto.ids.length ||
        dto.ids.some((id) => !current.has(id))
      ) {
        throw new AppException(SYLLABUS_ERRORS.ORDER_MISMATCH);
      }
      for (const [index, id] of dto.ids.entries()) {
        await tx.weeklyContent.update({
          where: { id },
          data: { sortOrder: index + 1 },
        });
      }
      await touchSyllabus(tx, syllabusId);
      const ordered = await tx.weeklyContent.findMany({
        where: { syllabusId },
        orderBy: [...BY_ORDER],
        include: WEEKLY_CONTENT_INCLUDE,
      });
      return ordered.map(toWeeklyContentDto);
    });
  }

  private async findRow(weeklyContentId: string) {
    const row = await this.prisma.weeklyContent.findUnique({
      where: { id: weeklyContentId },
      select: {
        syllabusId: true,
      },
    });
    if (!row) {
      throw new AppException(SYLLABUS_ERRORS.WEEKLY_CONTENT_NOT_FOUND);
    }
    return row;
  }
}

async function assertClosInSyllabus(
  tx: Prisma.TransactionClient,
  syllabusId: string,
  cloIds: readonly string[],
): Promise<void> {
  if (cloIds.length === 0) {
    return;
  }
  const found = await tx.cLO.count({
    where: { id: { in: [...cloIds] }, syllabusId },
  });
  if (found !== cloIds.length) {
    throw new AppException(SYLLABUS_ERRORS.CLO_NOT_IN_SYLLABUS, [
      {
        field: SYLLABUS_FIELD.WEEKLY_CLOS,
        constraints: [SYLLABUS_ERRORS.CLO_NOT_IN_SYLLABUS.message],
      },
    ]);
  }
}

function requiredRichText(html: string): string {
  const clean = sanitizeRichText(html);
  if (clean === null) {
    throw new AppException(COMMON_ERRORS.VALIDATION_FAILED, [
      {
        field: SYLLABUS_FIELD.CONTENT,
        constraints: [WEEKLY_CONTENT_REQUIRED],
      },
    ]);
  }
  return clean;
}
