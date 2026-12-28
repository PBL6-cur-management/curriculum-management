import { Injectable } from '@nestjs/common';
import {
  ChangeRequestStatus,
  Prisma,
  ProgramVersionStatus,
} from '../../generated/prisma/client.js';
import type {
  AccessContext,
  ScopeTarget,
} from '../../shared/authz/access-context.js';
import { canEditCopy } from '../../shared/change-requests/request-draft.js';
import { EDIT_PATH, editPathFor } from '../../shared/authz/edit-path.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { toCreditBreakdownDto } from '../../shared/curriculum/credit-breakdown.dto.js';
import {
  curriculumWarnings,
  toWarningItem,
} from '../../shared/curriculum/curriculum-warnings.js';
import { programCredits } from '../../shared/curriculum/program-credits.js';
import { rowCredits } from '../../shared/curriculum/row-course.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { programContentTarget } from '../../shared/programs/program-content-target.js';
import {
  programEditState,
  programTarget,
} from '../../shared/programs/program-target.js';
import {
  canEditCorrection,
  correctionEditPath,
  isCorrectionDraft,
} from '../../shared/releases/correction-access.js';
import { itemTarget } from '../../shared/curriculum/item-target.js';
import {
  holdsGroupScope,
  VERSION_SELECT,
  type VersionRow,
} from './curriculum-access.js';
import {
  ITEM_INCLUDE,
  ITEM_ORDER,
  toCurriculumItemDto,
  toCurriculumVersionDto,
  toKnowledgeBlockDto,
  type CurriculumDto,
  type CurriculumItemDto,
} from './curriculum.dto.js';
import { blockTotals, semesterTotals } from './curriculum-totals.js';
import { CURRICULUM_ERRORS } from './curriculum.errors.js';
import { GROUP_INCLUDE, toElectiveGroupDto } from './elective-group.dto.js';
import { TRACK_INCLUDE, toProgramTrackDto } from './program-track.dto.js';

// A row with the version and course facts a write needs to decide on scope and edit path.
export interface WritableItem {
  id: string;
  versionId: string;
  courseId: string;
  plannedSemester: number;
  trackId?: string | null;
  isElective?: boolean;
  electiveGroupId: string | null;
  version: VersionRow;
  course: { courseCode: string; ownerGroupId: string | null };
}

// Match EC-10 in curriculumWarnings: earliest source in the common frame or the row's track.
function semesterLookup(
  rows: readonly {
    trackId: string | null;
    courseId: string;
    plannedSemester: number;
  }[],
) {
  const cache = new Map<string | null, Map<string, number>>();
  return (trackId: string | null) => {
    const cached = cache.get(trackId);
    if (cached) return cached;
    const semesters = new Map<string, number>();
    for (const row of rows) {
      if (row.trackId != null && row.trackId !== trackId) continue;
      const previous = semesters.get(row.courseId);
      if (previous === undefined || row.plannedSemester < previous)
        semesters.set(row.courseId, row.plannedSemester);
    }
    cache.set(trackId, semesters);
    return semesters;
  };
}

// The read side of the curriculum screen, and the lookups every write in this feature starts with.
@Injectable()
export class CurriculumReadService {
  constructor(private readonly prisma: PrismaService) {}

  async read(versionId: string, access: AccessContext): Promise<CurriculumDto> {
    const version = await this.findVersion(versionId);
    access.assertCan(PERMISSIONS.PROGRAM_VIEW, programTarget(version.program));
    const [rows, groups, tracks, blocks, state] = await Promise.all([
      this.prisma.curriculumItem.findMany({
        where: { versionId },
        include: ITEM_INCLUDE,
        orderBy: ITEM_ORDER,
      }),
      this.prisma.electiveGroup.findMany({
        where: { versionId },
        include: GROUP_INCLUDE,
        orderBy: { groupCode: 'asc' },
      }),
      this.prisma.programTrack
        ? this.prisma.programTrack.findMany({
            where: { versionId },
            include: TRACK_INCLUDE,
            orderBy: [{ sortOrder: 'asc' }, { trackCode: 'asc' }],
          })
        : Promise.resolve([]),
      this.prisma.knowledgeBlock.findMany({ orderBy: { blockCode: 'asc' } }),
      programEditState(this.prisma, version.programId),
    ]);
    const blockNames = new Map(
      blocks.map((block) => [block.blockCode, block.blockName]),
    );
    const semestersFor = semesterLookup(rows);
    const editable = version.status === ProgramVersionStatus.DRAFT;
    const copy = version.sourceRequest;
    const correction = isCorrectionDraft(version);
    const editPath = correction
      ? correctionEditPath(access)
      : copy
        ? EDIT_PATH.DIRECT
        : editPathFor(
            access,
            PERMISSIONS.CURRICULUM_EDIT,
            await programContentTarget(this.prisma, version.program),
            state,
          );
    // A request's working copy is editable by its creator while the request is a Draft; otherwise the old rule.
    const canEditRow = (target: ScopeTarget) =>
      editable &&
      (correction
        ? canEditCorrection(access)
        : copy
          ? canEditCopy(access, PERMISSIONS.CURRICULUM_EDIT, target, copy)
          : editPathFor(access, PERMISSIONS.CURRICULUM_EDIT, target, state) ===
            EDIT_PATH.DIRECT);
    const canEditStructure = canEditRow(programTarget(version.program));
    // In memory over the caller's assignments, so a row each costs nothing.
    const items = rows.map((row, index) =>
      toCurriculumItemDto(row, {
        displayOrder: index + 1,
        semesterOfCourse: semestersFor(row.trackId),
        blockNames,
        canEdit: canEditRow(itemTarget(version, row.course)),
      }),
    );
    const totalsInput = rows.map((row) => ({
      plannedSemester: row.plannedSemester,
      isElective: row.isElective,
      credits: rowCredits(row),
      blockSymbol: row.blockSymbol ?? row.course.knowledgeBlock?.blockCode ?? null,
    }));
    const warningItems = rows.map(toWarningItem);
    const warningGroups = groups.map((group) => ({
      id: group.id,
      groupCode: group.groupCode,
      minCredits: group.minCredits,
      minCourses: group.minCourses,
    }));
    const zero = new Prisma.Decimal(0);
    const versionDeclared = toCreditBreakdownDto({
      compulsory: version.compulsoryCredits,
      elective: version.electiveCredits,
      total: version.totalCredits,
    });
    const commonComputed = programCredits(
      rows.filter((row) => row.trackId == null).map(toWarningItem),
      groups.filter((group) => group.trackId == null),
    );
    const commonCreditsDto = toCreditBreakdownDto(commonComputed);
    // Evaluate each track independently using its own declared credits (when present)
    // so adding/editing courses in one specialization never distorts other tracks.
    const trackCredits = tracks.map((track) => {
      const trackOnlyComputed = programCredits(
        rows.filter((row) => row.trackId === track.id).map(toWarningItem),
        groups.filter((group) => group.trackId === track.id),
      );
      const fullComputed = {
        compulsory: commonComputed.compulsory.plus(
          trackOnlyComputed.compulsory,
        ),
        elective: commonComputed.elective.plus(trackOnlyComputed.elective),
        total: commonComputed.total.plus(trackOnlyComputed.total),
      };
      const hasOwnDeclared =
        track.compulsoryCredits !== null || track.electiveCredits !== null;
      const trackDeclCompulsory = track.compulsoryCredits ?? zero;
      const trackDeclElective = track.electiveCredits ?? zero;
      const trackOnlyDeclared = hasOwnDeclared
        ? {
            compulsory: trackDeclCompulsory,
            elective: trackDeclElective,
            total: trackDeclCompulsory.plus(trackDeclElective),
          }
        : null;
      const fullDeclared = trackOnlyDeclared
        ? {
            compulsory: commonComputed.compulsory.plus(
              trackOnlyDeclared.compulsory,
            ),
            elective: commonComputed.elective.plus(trackOnlyDeclared.elective),
            total: commonComputed.total.plus(trackOnlyDeclared.total),
          }
        : {
            compulsory: version.compulsoryCredits,
            elective: version.electiveCredits,
            total: version.totalCredits,
          };
      return {
        trackId: track.id,
        computed: toCreditBreakdownDto(fullComputed),
        declared: toCreditBreakdownDto(fullDeclared),
        mismatch:
          !fullComputed.compulsory.equals(fullDeclared.compulsory) ||
          !fullComputed.elective.equals(fullDeclared.elective),
        trackComputed: toCreditBreakdownDto(trackOnlyComputed),
        trackDeclared: trackOnlyDeclared
          ? toCreditBreakdownDto(trackOnlyDeclared)
          : null,
      };
    });
    const programCreditsDto =
      trackCredits.length > 0
        ? {
            computed: trackCredits[0]!.computed,
            declared: trackCredits[0]!.declared,
            mismatch: trackCredits[0]!.mismatch,
          }
        : {
            computed: commonCreditsDto,
            declared: versionDeclared,
            mismatch:
              !commonComputed.compulsory.equals(version.compulsoryCredits) ||
              !commonComputed.elective.equals(version.electiveCredits),
          };
    return {
      version: toCurriculumVersionDto(version),
      editPath,
      canEditStructure,
      canAddItems: correction
        ? editable && canEditCorrection(access)
        : copy
          ? editable &&
            copy.createdById === access.userId &&
            copy.status === ChangeRequestStatus.DRAFT &&
            (canEditStructure || holdsGroupScope(access))
          : editable &&
            !state.released &&
            (editPath === EDIT_PATH.DIRECT || holdsGroupScope(access)),
      items,
      semesters: semesterTotals(version.semesterCount, totalsInput),
      blocks: blockTotals(totalsInput, blockNames),
      knowledgeBlocks: blocks.map(toKnowledgeBlockDto),
      electiveGroups: groups.map(toElectiveGroupDto),
      tracks: tracks.map(toProgramTrackDto),
      commonCredits: commonCreditsDto,
      programCredits: programCreditsDto,
      trackCredits,
      warnings: curriculumWarnings({
        semesterCount: version.semesterCount,
        items: warningItems,
        groups: warningGroups,
      }),
    };
  }

  // One row as the screen shows it, re-read after a write so totals-dependent fields are current.
  async itemDto(
    itemId: string,
    access: AccessContext,
  ): Promise<CurriculumItemDto> {
    const row = await this.prisma.curriculumItem.findUniqueOrThrow({
      where: { id: itemId },
      include: { ...ITEM_INCLUDE, version: { select: VERSION_SELECT } },
    });
    const [siblings, block, state] = await Promise.all([
      this.prisma.curriculumItem.findMany({
        where: { versionId: row.versionId },
        select: { id: true, courseId: true, plannedSemester: true, trackId: true },
        orderBy: ITEM_ORDER,
      }),
      row.blockSymbol
        ? this.prisma.knowledgeBlock.findUnique({
            where: { blockCode: row.blockSymbol },
          })
        : null,
      programEditState(this.prisma, row.version.programId),
    ]);
    return toCurriculumItemDto(row, {
      displayOrder: siblings.findIndex((sibling) => sibling.id === row.id) + 1,
      semesterOfCourse: semesterLookup(siblings)(row.trackId),
      blockNames: new Map(block ? [[block.blockCode, block.blockName]] : []),
      canEdit:
        row.version.status === ProgramVersionStatus.DRAFT &&
        (isCorrectionDraft(row.version)
          ? canEditCorrection(access)
          : row.version.sourceRequest
            ? canEditCopy(
                access,
                PERMISSIONS.CURRICULUM_EDIT,
                itemTarget(row.version, row.course),
                row.version.sourceRequest,
              )
            : editPathFor(
                access,
                PERMISSIONS.CURRICULUM_EDIT,
                itemTarget(row.version, row.course),
                state,
              ) === EDIT_PATH.DIRECT),
    });
  }

  async findVersion(versionId: string): Promise<VersionRow> {
    const version = await this.prisma.programVersion.findUnique({
      where: { id: versionId },
      select: VERSION_SELECT,
    });
    if (!version) {
      throw new AppException(CURRICULUM_ERRORS.VERSION_NOT_FOUND);
    }
    return version;
  }

  async findItem(itemId: string): Promise<WritableItem> {
    const item = await this.prisma.curriculumItem.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        versionId: true,
        courseId: true,
        plannedSemester: true,
        trackId: true,
        isElective: true,
        electiveGroupId: true,
        version: { select: VERSION_SELECT },
        course: { select: { courseCode: true, ownerGroupId: true } },
      },
    });
    if (!item) {
      throw new AppException(CURRICULUM_ERRORS.ITEM_NOT_FOUND);
    }
    return item;
  }
}
