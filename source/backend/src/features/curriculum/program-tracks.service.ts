import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import {
  AUTO_CODE_RETRY_ATTEMPTS,
  initialsCode,
  isPrismaUniqueViolation,
  uniqueCode,
} from '../../shared/codes/auto-code.js';
import { toWireDecimal } from '../../shared/decimal/decimal.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { mapUniqueViolation } from '../../shared/prisma/unique-violation.js';
import { programTarget } from '../../shared/programs/program-target.js';
import { assertCurriculumWrite, VERSION_SELECT } from './curriculum-access.js';
import { CurriculumReadService } from './curriculum-read.service.js';
import { TRACK_ERRORS } from './program-track-access.js';
import { syncDraftVersionCredits } from './sync-version-credits.js';
import {
  BulkAssignTrackMode,
  TRACK_INCLUDE,
  TRACK_LIMITS,
  toProgramTrackDto,
  type BulkAssignTrackItemsDto,
  type BulkAssignTrackResultDto,
  type CreateProgramTrackDto,
  type ProgramTrackDto,
  type UpdateProgramTrackDto,
} from './program-track.dto.js';

export { TRACK_ERRORS } from './program-track-access.js';

@Injectable()
export class ProgramTracksService {
  private readonly logger = new Logger(ProgramTracksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: CurriculumReadService,
  ) {}

  async list(
    versionId: string,
    access: AccessContext,
  ): Promise<ProgramTrackDto[]> {
    const version = await this.reader.findVersion(versionId);
    access.assertCan(PERMISSIONS.PROGRAM_VIEW, programTarget(version.program));
    const rows = await this.prisma.programTrack.findMany({
      where: { versionId },
      include: TRACK_INCLUDE,
      orderBy: [{ sortOrder: 'asc' }, { trackCode: 'asc' }],
    });
    return rows.map(toProgramTrackDto);
  }

  async create(
    versionId: string,
    dto: CreateProgramTrackDto,
    access: AccessContext,
  ): Promise<ProgramTrackDto> {
    const version = await this.reader.findVersion(versionId);
    await assertCurriculumWrite(
      this.prisma,
      access,
      version,
      programTarget(version.program),
    );
    const nextSortOrder =
      dto.sortOrder !== undefined
        ? dto.sortOrder
        : ((
            await this.prisma.programTrack.aggregate?.({
              where: { versionId },
              _max: { sortOrder: true },
            })
          )?._max?.sortOrder ?? 0) + 1;
    const manualCode = dto.trackCode?.trim() || null;
    const maxAttempts = manualCode ? 1 : AUTO_CODE_RETRY_ATTEMPTS;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const trackCode =
        manualCode ?? (await this.generateTrackCode(versionId, dto.trackName));
      try {
        const created = await this.prisma.programTrack.create({
          data: {
            versionId,
            trackCode,
            trackName: dto.trackName,
            englishName: dto.englishName ?? null,
            description: dto.description ?? null,
            sortOrder: nextSortOrder,
            compulsoryCredits: dto.compulsoryCredits ?? null,
            electiveCredits: dto.electiveCredits ?? null,
          },
          include: TRACK_INCLUDE,
        });
        this.logger.log(
          `Track ${created.trackCode} created in version ${versionId} by ${access.userId}`,
        );
        return toProgramTrackDto(created);
      } catch (error) {
        if (
          !manualCode &&
          isPrismaUniqueViolation(error) &&
          attempt < maxAttempts
        ) {
          continue;
        }
        throw mapUniqueViolation(
          error,
          TRACK_ERRORS.TRACK_CODE_TAKEN,
          'trackCode',
        );
      }
    }
    throw new AppException(TRACK_ERRORS.TRACK_CODE_TAKEN);
  }

  private async generateTrackCode(
    versionId: string,
    trackName: string,
  ): Promise<string> {
    const base = initialsCode(trackName, 10);
    const existing = await this.prisma.programTrack.findMany({
      where: { versionId },
      select: { trackCode: true },
    });
    return uniqueCode(
      base,
      existing.map((item) => item.trackCode),
      TRACK_LIMITS.CODE_MAX,
      '_',
    );
  }

  async update(
    trackId: string,
    dto: UpdateProgramTrackDto,
    access: AccessContext,
  ): Promise<ProgramTrackDto> {
    const existing = await this.prisma.programTrack.findUnique({
      where: { id: trackId },
      include: { version: { select: VERSION_SELECT } },
    });
    if (!existing) throw new AppException(TRACK_ERRORS.TRACK_NOT_FOUND);
    await assertCurriculumWrite(
      this.prisma,
      access,
      existing.version,
      programTarget(existing.version.program),
    );
    const updated = await this.prisma.programTrack
      .update({
        where: { id: trackId },
        data: {
          ...(dto.trackCode ? { trackCode: dto.trackCode } : {}),
          ...(dto.trackName !== undefined && { trackName: dto.trackName }),
          ...(dto.englishName !== undefined && {
            englishName: dto.englishName,
          }),
          ...(dto.description !== undefined && {
            description: dto.description,
          }),
          ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
          ...(dto.compulsoryCredits !== undefined && {
            compulsoryCredits: dto.compulsoryCredits,
          }),
          ...(dto.electiveCredits !== undefined && {
            electiveCredits: dto.electiveCredits,
          }),
        },
        include: TRACK_INCLUDE,
      })
      .catch((error: unknown) => {
        throw mapUniqueViolation(
          error,
          TRACK_ERRORS.TRACK_CODE_TAKEN,
          'trackCode',
        );
      });
    this.logger.log(`Track ${trackId} updated by ${access.userId}`);
    return toProgramTrackDto(updated);
  }

  async remove(trackId: string, access: AccessContext): Promise<void> {
    const existing = await this.prisma.programTrack.findUnique({
      where: { id: trackId },
      include: {
        version: { select: VERSION_SELECT },
      },
    });
    if (!existing) throw new AppException(TRACK_ERRORS.TRACK_NOT_FOUND);
    await assertCurriculumWrite(
      this.prisma,
      access,
      existing.version,
      programTarget(existing.version.program),
    );
    await this.prisma.$transaction(async (tx) => {
      const items = await tx.curriculumItem.findMany({
        where: { trackId },
        select: { courseId: true },
      });
      const collision = await tx.curriculumItem.findFirst({
        where: {
          versionId: existing.versionId,
          trackId: null,
          courseId: { in: items.map((item) => item.courseId) },
        },
        select: { course: { select: { courseCode: true, courseName: true } } },
      });
      if (collision) {
        throw new AppException({
          ...TRACK_ERRORS.TRACK_COMMON_CORE_CONFLICT,
          message: `Không thể xóa định hướng: học phần ${collision.course.courseCode} — ${collision.course.courseName} đã tồn tại trong khung chung.`,
        });
      }
      // Keep row ids and their requisites/PLO/CLO mappings before the track's cascades run.
      await tx.curriculumItem.updateMany({
        where: { trackId },
        data: { trackId: null },
      });
      await tx.electiveGroup.updateMany({
        where: { trackId },
        data: { trackId: null },
      });
      await tx.programTrack.delete({ where: { id: trackId } });
      await syncDraftVersionCredits(tx, existing.versionId);
    });
    this.logger.log(
      `Track ${existing.trackCode} removed from version ${existing.versionId} by ${access.userId}`,
    );
  }

  async bulkAssign(
    versionId: string,
    dto: BulkAssignTrackItemsDto,
    access: AccessContext,
  ): Promise<BulkAssignTrackResultDto> {
    const version = await this.reader.findVersion(versionId);
    await assertCurriculumWrite(
      this.prisma,
      access,
      version,
      programTarget(version.program),
    );
    const itemIds = [...new Set(dto.itemIds)];
    const trackIds = [...new Set(dto.trackIds)];

    const result = await this.prisma.$transaction(async (tx) => {
      let foundTracks: {
        id: string;
        trackCode?: string;
        compulsoryCredits?: Prisma.Decimal | null;
      }[] = [];
      if (trackIds.length > 0) {
        foundTracks = await tx.programTrack.findMany({
          where: { id: { in: trackIds }, versionId },
          select: { id: true, trackCode: true, compulsoryCredits: true },
        });
        if (foundTracks.length !== trackIds.length) {
          throw new AppException(TRACK_ERRORS.TRACK_NOT_FOUND);
        }
      }

      const sources = await tx.curriculumItem.findMany({
        where: { id: { in: itemIds }, versionId },
        include: {
          course: { select: { credits: true } },
          requisites: true,
          ploMappings: { include: { cloLinks: true } },
        },
      });
      const existing = await tx.curriculumItem.findMany({
        where: { versionId },
        select: {
          id: true,
          trackId: true,
          courseId: true,
          isElective: true,
          plannedSemester: true,
          sortOrder: true,
          course: { select: { credits: true } },
        },
      });

      const pairKey = (trackId: string | null, courseId: string): string =>
        `${trackId ?? ''}|${courseId}`;
      const taken = new Set(
        existing.map((e) => pairKey(e.trackId, e.courseId)),
      );

      // Guard DUPLICATE_COURSE invariants before mutating:
      // 1) A common-core course (trackId === null) cannot be COPY-ed into a track (it already applies to all tracks).
      // 2) A course cannot be moved to common core while another track row for the same course would remain.
      if (trackIds.length > 0 && dto.mode === BulkAssignTrackMode.COPY) {
        const fromCommon = sources.find(
          (src) => src.trackId === null || taken.has(pairKey(null, src.courseId)),
        );
        if (fromCommon) {
          throw new AppException({
            ...TRACK_ERRORS.TRACK_COMMON_CORE_CONFLICT,
            message:
              'Không thể sao chép học phần thuộc Khung chung vào định hướng chuyên sâu (học phần Khung chung đã áp dụng cho mọi định hướng).',
          });
        }
      }
      if (trackIds.length === 0) {
        const movedIds = new Set(sources.map((s) => s.id));
        for (const src of sources) {
          if (src.trackId === null) continue;
          const remainingTrackRow = existing.find(
            (e) =>
              e.courseId === src.courseId &&
              e.trackId !== null &&
              !movedIds.has(e.id),
          );
          if (remainingTrackRow) {
            throw new AppException({
              ...TRACK_ERRORS.TRACK_COMMON_CORE_CONFLICT,
              message:
                'Không thể đưa về Khung chung vì học phần còn tồn tại ở định hướng khác. Hãy gỡ bản ở các định hướng còn lại trước.',
            });
          }
        }
      }

      // Enforce compulsory credit caps on target tracks before mutating.
      const cappedTracks = foundTracks.filter(
        (
          t,
        ): t is {
          id: string;
          trackCode?: string;
          compulsoryCredits: Prisma.Decimal;
        } => t.compulsoryCredits !== null && t.compulsoryCredits !== undefined,
      );
      if (cappedTracks.length > 0) {
        const zero = new Prisma.Decimal(0);
        const currentBB = new Map<string, Prisma.Decimal>();
        const projectedBB = new Map<string, Prisma.Decimal>();
        for (const e of existing) {
          if (e.trackId && !e.isElective && e.course?.credits !== undefined) {
            const next = (currentBB.get(e.trackId) ?? zero).add(
              e.course.credits,
            );
            currentBB.set(e.trackId, next);
            projectedBB.set(e.trackId, next);
          }
        }
        const simTaken = new Set(taken);
        const simTargets: (string | null)[] =
          trackIds.length > 0 ? trackIds : [null];
        const addBB = (tid: string | null, delta: Prisma.Decimal) => {
          if (!tid) return;
          projectedBB.set(tid, (projectedBB.get(tid) ?? zero).add(delta));
        };
        for (const src of sources) {
          const credits = src.course?.credits ?? zero;
          const nextElective = dto.isElective ?? src.isElective;
          let cloneTargets = simTargets;
          if (dto.mode === BulkAssignTrackMode.MOVE) {
            const first = simTargets[0] ?? null;
            cloneTargets = simTargets.slice(1);
            if (src.trackId === first) {
              if (
                dto.isElective !== undefined &&
                dto.isElective !== src.isElective &&
                first !== null
              ) {
                addBB(first, dto.isElective ? credits.neg() : credits);
              }
            } else if (!simTaken.has(pairKey(first, src.courseId))) {
              if (!src.isElective) addBB(src.trackId, credits.neg());
              if (!nextElective) addBB(first, credits);
              simTaken.delete(pairKey(src.trackId, src.courseId));
              simTaken.add(pairKey(first, src.courseId));
            }
          }
          for (const targetTrackId of cloneTargets) {
            const key = pairKey(targetTrackId, src.courseId);
            if (simTaken.has(key)) continue;
            if (!nextElective) addBB(targetTrackId, credits);
            simTaken.add(key);
          }
        }
        for (const track of cappedTracks) {
          const cur = currentBB.get(track.id) ?? zero;
          const proj = projectedBB.get(track.id) ?? zero;
          if (proj.gt(track.compulsoryCredits) && proj.gt(cur)) {
            const label = track.trackCode ?? track.id;
            throw new AppException({
              ...TRACK_ERRORS.TRACK_COMPULSORY_CREDITS_EXCEEDED,
              message: `Chuyên ngành ${label} vượt định mức tín chỉ bắt buộc (${toWireDecimal(proj)} / ${toWireDecimal(track.compulsoryCredits)} TC).`,
            });
          }
        }
      }

      const maxSort = new Map<number, number>();
      for (const e of existing) {
        maxSort.set(
          e.plannedSemester,
          Math.max(maxSort.get(e.plannedSemester) ?? 0, e.sortOrder),
        );
      }

      const targets: (string | null)[] =
        trackIds.length > 0 ? trackIds : [null];
      const counts = { updated: 0, created: 0, skipped: 0 };

      const clone = async (
        source: (typeof sources)[number],
        targetTrackId: string | null,
      ): Promise<void> => {
        const key = pairKey(targetTrackId, source.courseId);
        if (taken.has(key)) {
          counts.skipped += 1;
          return;
        }
        if (targetTrackId !== null && taken.has(pairKey(null, source.courseId))) {
          throw new AppException({
            ...TRACK_ERRORS.TRACK_COMMON_CORE_CONFLICT,
            message:
              'Không thể gán học phần đang thuộc Khung chung vào định hướng chuyên sâu.',
          });
        }
        const sortOrder = (maxSort.get(source.plannedSemester) ?? 0) + 1;
        maxSort.set(source.plannedSemester, sortOrder);
        const created = await tx.curriculumItem.create({
          data: {
            versionId,
            trackId: targetTrackId,
            plannedSemester: source.plannedSemester,
            sortOrder,
            courseId: source.courseId,
            blockSymbol: source.blockSymbol,
            isElective: dto.isElective ?? source.isElective,
            isCore: source.isCore,
            electiveGroupId: null,
            htDa: source.htDa,
            tqDa: source.tqDa,
            minStudiedScore: source.minStudiedScore,
            minTransferScore: source.minTransferScore,
            note: source.note,
          },
          select: { id: true },
        });
        if (source.requisites.length > 0) {
          await tx.curriculumRequisite.createMany({
            data: source.requisites.map((r) => ({
              itemId: created.id,
              sourceCourseId: r.sourceCourseId,
              relationType: r.relationType,
              minScore: r.minScore,
            })),
          });
        }
        if (source.ploMappings.length > 0) {
          await tx.coursePLOMapping.createMany({
            data: source.ploMappings.map((m) => ({
              curriculumItemId: created.id,
              ploId: m.ploId,
              weight: m.weight,
              contributionLevel: m.contributionLevel,
            })),
          });
          const cloRows = source.ploMappings.flatMap((m) =>
            m.cloLinks.map((l) => ({
              curriculumItemId: created.id,
              ploId: l.ploId,
              cloId: l.cloId,
            })),
          );
          if (cloRows.length > 0) {
            await tx.cLOPLOMapping.createMany({ data: cloRows });
          }
        }
        taken.add(key);
        counts.created += 1;
      };

      for (const source of sources) {
        let cloneTargets = targets;
        if (dto.mode === BulkAssignTrackMode.MOVE) {
          const first = targets[0] ?? null;
          cloneTargets = targets.slice(1);
          if (source.trackId === first) {
            if (
              dto.isElective !== undefined &&
              dto.isElective !== source.isElective
            ) {
              await tx.curriculumItem.update({
                where: { id: source.id },
                data: {
                  isElective: dto.isElective,
                  ...(!dto.isElective && { electiveGroupId: null }),
                },
              });
              counts.updated += 1;
            } else {
              counts.skipped += 1;
            }
          } else if (taken.has(pairKey(first, source.courseId))) {
            counts.skipped += 1;
          } else {
            await tx.curriculumItem.update({
              where: { id: source.id },
              data: {
                trackId: first,
                electiveGroupId: null,
                ...(dto.isElective !== undefined && {
                  isElective: dto.isElective,
                }),
              },
            });
            taken.delete(pairKey(source.trackId, source.courseId));
            taken.add(pairKey(first, source.courseId));
            counts.updated += 1;
          }
        }
        for (const targetTrackId of cloneTargets) {
          await clone(source, targetTrackId);
        }
      }
      await syncDraftVersionCredits(tx, versionId, [
        ...sources.map((source) => source.trackId),
        ...targets,
      ]);
      return counts;
    });
    this.logger.log(
      `Bulk-assign in version ${versionId}: ${JSON.stringify(result)} by ${access.userId}`,
    );
    return result;
  }
}
