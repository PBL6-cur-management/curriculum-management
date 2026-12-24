import type { Prisma } from '../../generated/prisma/client.js';
import {
  RELATION_TYPE_LABELS,
  VERSION_INFO_LABELS,
} from '../../shared/change-requests/diff/diff-labels.js';
import type { SnapshotEntry } from '../../shared/change-requests/diff/snapshot-entry.js';
import {
  entry,
  scalar,
} from '../../shared/change-requests/diff/snapshot-scalar.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { APPLIED_VERSION_ERRORS } from '../../shared/releases/applied-version.errors.js';
import { RELEASE_ERRORS } from '../../shared/releases/release.errors.js';
import { toSemesterDto } from '../../shared/releases/semester.dto.js';
import type { IssuedVersionDto } from './dto/version-comparison.dto.js';
import {
  VERSION_COMPARE_FIELDS,
  RELEASED_SNAPSHOT_ENTITY,
  RELEASED_VERSION_INFO_FIELDS,
} from './version-comparison.constants.js';

export interface ReleasedProgramSnapshot {
  version: IssuedVersionDto;
  entries: SnapshotEntry[];
  unpinned: { courseId: string; label: string }[];
  pinsByCourseCode: ReadonlyMap<
    string,
    { courseId: string; syllabusId: string; revisionNumber: number }
  >;
}

const PIN_SELECT = {
  id: true,
  courseId: true,
  status: true,
  revisionNumber: true,
  sourceRequestId: true,
} as const satisfies Prisma.SyllabusSelect;
type Pin = Prisma.SyllabusGetPayload<{ select: typeof PIN_SELECT }>;

function isIssuedRevision(
  syllabus: Pin | null,
  courseId: string,
): syllabus is Pin & { revisionNumber: number } {
  return (
    syllabus !== null &&
    syllabus.courseId === courseId &&
    syllabus.status !== 'DRAFT' &&
    syllabus.revisionNumber !== null &&
    syllabus.sourceRequestId === null
  );
}

export async function readReleasedVersionSnapshot(
  db: Prisma.TransactionClient,
  programId: string,
  versionId: string,
): Promise<ReleasedProgramSnapshot> {
  const version = await db.programVersion.findFirst({
    where: { id: versionId, programId },
    include: {
      effectiveSemester: true,
      tracks: { orderBy: [{ sortOrder: 'asc' }, { trackCode: 'asc' }] },
      electiveGroups: {
        include: { track: { select: { trackCode: true } } },
      },
      plos: true,
      curriculumItems: {
        include: {
          course: { select: { courseCode: true } },
          electiveGroup: { select: { groupCode: true } },
          track: { select: { trackCode: true } },
          syllabus: { select: PIN_SELECT },
          requisites: {
            include: { sourceCourse: { select: { courseCode: true } } },
          },
          ploMappings: {
            include: {
              plo: { select: { ploCode: true, versionId: true } },
              cloLinks: {
                include: {
                  clo: {
                    select: { cloCode: true, syllabus: { select: PIN_SELECT } },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!version) throw new AppException(RELEASE_ERRORS.VERSION_NOT_FOUND);
  if (
    version.status === 'DRAFT' ||
    version.sourceRequestId !== null ||
    !version.versionNumber ||
    !version.publishedAt ||
    !version.effectiveSemester
  ) {
    throw new AppException(APPLIED_VERSION_ERRORS.VERSION_NOT_ISSUED);
  }
  const entries: SnapshotEntry[] = [];
  const unpinned: ReleasedProgramSnapshot['unpinned'] = [];
  const pinsByCourseCode = new Map<
    string,
    { courseId: string; syllabusId: string; revisionNumber: number }
  >();
  for (const field of RELEASED_VERSION_INFO_FIELDS) {
    entries.push(
      entry(
        'VERSION_INFO',
        field,
        VERSION_INFO_LABELS[field] ?? VERSION_COMPARE_FIELDS[field],
        version.id,
        {
          value: scalar(version[field]),
        },
      ),
    );
  }
  for (const track of version.tracks ?? []) {
    entries.push(
      entry(
        'PROGRAM_TRACK',
        track.trackCode,
        `${track.trackCode} ${track.trackName}`,
        track.id,
        {
          trackName: track.trackName,
          englishName: track.englishName,
          description: track.description,
          sortOrder: scalar(track.sortOrder),
          compulsoryCredits: scalar(track.compulsoryCredits),
          electiveCredits: scalar(track.electiveCredits),
        },
      ),
    );
  }
  for (const group of version.electiveGroups) {
    entries.push(
      entry(
        'ELECTIVE_GROUP',
        group.groupCode,
        `${group.groupCode} ${group.groupName}`,
        group.id,
        {
          groupName: group.groupName,
          track: group.track?.trackCode ?? null,
          minCredits: scalar(group.minCredits),
          minCourses: scalar(group.minCourses),
        },
      ),
    );
  }
  for (const item of version.curriculumItems) {
    const syllabus = item.syllabus;
    if (item.courseNameSnapshot === null || item.creditsSnapshot === null) {
      throw new AppException(APPLIED_VERSION_ERRORS.SNAPSHOT_INCOMPLETE);
    }
    const code = item.course.courseCode;
    const trackCode = item.track?.trackCode ?? null;
    const itemKey = trackCode ? `${code}@${trackCode}` : code;
    const codeDisplay = trackCode ? `${code} [${trackCode}]` : code;
    const label = trackCode
      ? `${code} ${item.courseNameSnapshot} [${trackCode}]`
      : `${code} ${item.courseNameSnapshot}`;
    entries.push(
      entry('CURRICULUM_ITEM', itemKey, label, item.id, {
        courseName: item.courseNameSnapshot,
        credits: scalar(item.creditsSnapshot),
        plannedSemester: scalar(item.plannedSemester),
        sortOrder: scalar(item.sortOrder),
        blockSymbol: item.blockSymbol,
        isElective: scalar(item.isElective),
        isCore: scalar(item.isCore),
        electiveGroup: item.electiveGroup?.groupCode ?? null,
        track: trackCode,
        htDa: scalar(item.htDa),
        tqDa: scalar(item.tqDa),
        minStudiedScore: scalar(item.minStudiedScore),
        minTransferScore: scalar(item.minTransferScore),
        note: item.note,
      }),
    );
    // Publication permits no syllabus. A dangling or invalid pin is still corrupt.
    if (item.syllabusId === null && syllabus === null) {
      unpinned.push({ courseId: item.courseId, label });
    } else {
      if (
        !isIssuedRevision(syllabus, item.courseId) ||
        syllabus.id !== item.syllabusId
      ) {
        throw new AppException(APPLIED_VERSION_ERRORS.SNAPSHOT_INCOMPLETE);
      }
      entries.push(
        entry(
          RELEASED_SNAPSHOT_ENTITY.PINNED_SYLLABUS,
          itemKey,
          label,
          item.id,
          {
            syllabusId: syllabus.id,
            revisionNumber: scalar(syllabus.revisionNumber),
          },
        ),
      );
      pinsByCourseCode.set(itemKey, {
        courseId: item.courseId,
        syllabusId: syllabus.id,
        revisionNumber: syllabus.revisionNumber,
      });
    }
    for (const requisite of item.requisites) {
      const source = requisite.sourceCourse.courseCode;
      entries.push(
        entry(
          'CURRICULUM_REQUISITE',
          JSON.stringify([itemKey, source, requisite.relationType]),
          `${codeDisplay} ← ${source} (${RELATION_TYPE_LABELS[requisite.relationType]})`,
          requisite.id,
          { minScore: scalar(requisite.minScore) },
        ),
      );
    }
    for (const mapping of item.ploMappings) {
      // The composite FK protects the cell, but the PLO can still belong to
      // another version and the CLO to another course or syllabus revision.
      if (mapping.plo.versionId !== version.id) {
        throw new AppException(APPLIED_VERSION_ERRORS.SNAPSHOT_INCOMPLETE);
      }
      const plo = mapping.plo.ploCode;
      entries.push(
        entry(
          'COURSE_PLO',
          JSON.stringify([itemKey, plo]),
          `${codeDisplay} — ${plo}`,
          mapping.id,
          {
            weight: scalar(mapping.weight),
            contributionLevel: mapping.contributionLevel,
          },
        ),
      );
      for (const link of mapping.cloLinks) {
        const owner = link.clo.syllabus;
        if (
          !isIssuedRevision(owner, item.courseId) ||
          (item.syllabusId !== null && item.syllabusId !== owner.id)
        ) {
          throw new AppException(APPLIED_VERSION_ERRORS.SNAPSHOT_INCOMPLETE);
        }
        entries.push(
          entry(
            'CLO_PLO',
            JSON.stringify([itemKey, link.clo.cloCode, plo]),
            `${codeDisplay} — ${link.clo.cloCode} → ${plo}`,
            link.id,
            { linked: 'true' },
          ),
        );
      }
    }
  }
  for (const plo of version.plos) {
    entries.push(
      entry('PLO', plo.ploCode, plo.ploCode, plo.id, {
        description: plo.description,
        englishDescription: plo.englishDescription,
        competencyGroup: plo.competencyGroup,
        sortOrder: scalar(plo.sortOrder),
      }),
    );
  }
  // The drilldown URL identifies a course, not a track. Never substitute a
  // different track's pin when that course has no unique historical revision.
  const unavailable = new Set(unpinned.map((item) => item.courseId));
  const byCourse = new Map<string, string>();
  for (const { courseId, syllabusId } of pinsByCourseCode.values()) {
    if (byCourse.has(courseId) && byCourse.get(courseId) !== syllabusId)
      unavailable.add(courseId);
    byCourse.set(courseId, syllabusId);
  }
  for (const [key, pin] of pinsByCourseCode) {
    if (unavailable.has(pin.courseId)) pinsByCourseCode.delete(key);
  }
  return {
    version: {
      id: version.id,
      versionNumber: version.versionNumber,
      status: version.status,
      decisionNumber: version.decisionNumber,
      effectiveSemester: toSemesterDto(version.effectiveSemester),
    },
    entries,
    unpinned,
    pinsByCourseCode,
  };
}
