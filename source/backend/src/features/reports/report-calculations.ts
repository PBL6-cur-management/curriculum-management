import { Prisma } from '../../generated/prisma/client.js';
import { groupRequiredCredits } from '../../shared/curriculum/program-credits.js';
import { toWireDecimal } from '../../shared/decimal/decimal.js';
import type {
  ComparisonCourseDto,
  CreditBucketDto,
  CreditDistributionDto,
  ProgramComparisonDto,
  ReportVersionRefDto,
} from './dto/reports.dto.js';
import type { ReportItem, ReportVersion } from './report-source.reader.js';

const ZERO = new Prisma.Decimal(0);
const sum = (values: Prisma.Decimal[]) =>
  values.reduce((total, value) => total.plus(value), ZERO);

export const COURSE_TYPE_LABELS: Record<string, string> = {
  THEORY: 'Lý thuyết',
  PRACTICE: 'Thực hành',
  LAB: 'Thí nghiệm',
  PROJECT: 'Đồ án',
  CAPSTONE: 'Đồ án tốt nghiệp',
  INTERNSHIP: 'Thực tập',
  CONDITIONAL: 'Điều kiện',
};
export const NO_BLOCK_LABEL = 'Chưa gán khối kiến thức';

export function versionRef(version: ReportVersion): ReportVersionRefDto {
  return {
    id: version.id,
    programCode: version.programCode,
    programName: version.programName,
    versionNumber: version.versionNumber,
    decisionNumber: version.decisionNumber,
    status: version.status,
    totalCredits: toWireDecimal(version.totalCredits),
  };
}

function side(item: ReportItem) {
  return {
    plannedSemester: item.plannedSemester,
    credits: toWireDecimal(item.credits),
    isElective: item.isElective,
    blockSymbol: item.blockSymbol,
  };
}

function course(
  item: ReportItem,
  which: 'left' | 'right',
): ComparisonCourseDto {
  return {
    courseCode: item.courseCode,
    courseName: item.courseName,
    trackCode: item.trackCode,
    left: which === 'left' ? side(item) : null,
    right: which === 'right' ? side(item) : null,
    differences: [],
  };
}

// Track IDs change across versions. Compare the stable code within each version.
const courseKey = (item: ReportItem) =>
  `${item.courseId}:${item.trackCode ?? ''}`;
const equivalenceKey = (item: ReportItem) =>
  item.equivalenceGroupId &&
  `${item.equivalenceGroupId}:${item.trackCode ?? ''}`;
// Within a group, pairs follow course code order on each side; the rest stay exclusive.
export function compareVersions(
  left: ReportVersion,
  right: ReportVersion,
): ProgramComparisonDto {
  const rightByCourse = new Map(
    right.items.map((item) => [courseKey(item), item]),
  );
  const leftCourses = new Set(left.items.map(courseKey));
  const shared: ComparisonCourseDto[] = [];
  const leftRest: ReportItem[] = [];
  for (const item of left.items) {
    const other = rightByCourse.get(courseKey(item));
    if (!other) {
      leftRest.push(item);
      continue;
    }
    const differences: string[] = [];
    if (item.plannedSemester !== other.plannedSemester)
      differences.push('SEMESTER');
    if (!item.credits.equals(other.credits)) differences.push('CREDITS');
    if (item.isElective !== other.isElective) differences.push('ELECTIVE');
    if (item.blockSymbol !== other.blockSymbol) differences.push('BLOCK');
    shared.push({
      courseCode: item.courseCode,
      courseName: item.courseName,
      trackCode: item.trackCode,
      left: side(item),
      right: side(other),
      differences,
    });
  }
  const rightRest = right.items.filter(
    (item) => !leftCourses.has(courseKey(item)),
  );
  const byCode = (a: ReportItem, b: ReportItem) =>
    a.courseCode.localeCompare(b.courseCode);
  const equivalent: ProgramComparisonDto['equivalent'] = [];
  const pairedLeft = new Set<string>();
  const pairedRight = new Set<string>();
  const groups = new Set(
    leftRest.map(equivalenceKey).filter((key) => key !== null),
  );
  for (const group of [...groups].sort()) {
    const lefts = leftRest
      .filter((item) => equivalenceKey(item) === group)
      .sort(byCode);
    const rights = rightRest
      .filter((item) => equivalenceKey(item) === group)
      .sort(byCode);
    for (
      let index = 0;
      index < Math.min(lefts.length, rights.length);
      index += 1
    ) {
      equivalent.push({
        left: course(lefts[index]!, 'left'),
        right: course(rights[index]!, 'right'),
      });
      pairedLeft.add(lefts[index]!.id);
      pairedRight.add(rights[index]!.id);
    }
  }
  const leftOnly = leftRest
    .filter((item) => !pairedLeft.has(item.id))
    .map((item) => course(item, 'left'));
  const rightOnly = rightRest
    .filter((item) => !pairedRight.has(item.id))
    .map((item) => course(item, 'right'));
  return {
    left: versionRef(left),
    right: versionRef(right),
    summary: {
      sharedCount: shared.length,
      equivalentCount: equivalent.length,
      leftOnlyCount: leftOnly.length,
      rightOnlyCount: rightOnly.length,
      sharedCreditsLeft: toWireDecimal(
        sum(shared.map((row) => new Prisma.Decimal(row.left!.credits))),
      ),
      sharedCreditsRight: toWireDecimal(
        sum(shared.map((row) => new Prisma.Decimal(row.right!.credits))),
      ),
    },
    shared,
    equivalent,
    leftOnly,
    rightOnly,
  };
}

function buckets(
  items: ReportItem[],
  keyOf: (item: ReportItem) => string,
  labelOf: (key: string) => string,
  order: (a: string, b: string) => number,
): CreditBucketDto[] {
  const groups = new Map<string, ReportItem[]>();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => order(a, b))
    .map(([key, rows]) => {
      const compulsory = sum(
        rows.filter((row) => !row.isElective).map((row) => row.credits),
      );
      const elective = sum(
        rows.filter((row) => row.isElective).map((row) => row.credits),
      );
      return {
        key,
        label: labelOf(key),
        compulsory: toWireDecimal(compulsory),
        elective: toWireDecimal(elective),
        total: toWireDecimal(compulsory.plus(elective)),
        courseCount: rows.length,
      };
    });
}

// Every row's credits are distributed; an elective group's minimum is a requirement shown beside the
// distribution, never spread over semesters (BR-04). Every bucket table sums to totals.allRows.
export function creditDistribution(
  version: ReportVersion,
  blockNames: ReadonlyMap<string, string>,
): CreditDistributionDto {
  const compulsory = sum(
    version.items
      .filter((item) => !item.isElective)
      .map((item) => item.credits),
  );
  const electiveOffered = sum(
    version.items.filter((item) => item.isElective).map((item) => item.credits),
  );
  const requiredByTrack = new Map<string | null, Prisma.Decimal>();
  const add = (trackId: string | null, credits: Prisma.Decimal) => {
    const key = trackId ?? null;
    requiredByTrack.set(key, (requiredByTrack.get(key) ?? ZERO).plus(credits));
  };
  for (const item of version.items)
    if (!item.isElective) add(item.trackId, item.credits);
  let requiredIsPartial = false;
  for (const group of version.electiveGroups) {
    const members = version.items
      .filter(
        (item) => item.isElective && item.electiveGroupCode === group.groupCode,
      )
      .map((item) => item.credits);
    if (
      members.length < (group.minCourses ?? 0) ||
      sum(members).lt(group.minCredits ?? ZERO)
    )
      requiredIsPartial = true;
    add(
      group.trackId,
      groupRequiredCredits({ ...group, id: group.groupCode }, members),
    );
  }
  const common = requiredByTrack.get(null) ?? ZERO;
  requiredByTrack.delete(null);
  const required = common.plus(
    Prisma.Decimal.max(ZERO, ...requiredByTrack.values()),
  );
  const typeOrder = Object.keys(COURSE_TYPE_LABELS);
  return {
    version: versionRef(version),
    totals: {
      allRows: toWireDecimal(compulsory.plus(electiveOffered)),
      compulsory: toWireDecimal(compulsory),
      electiveOffered: toWireDecimal(electiveOffered),
      required: toWireDecimal(required),
      declaredTotal: toWireDecimal(version.totalCredits),
      declaredCompulsory: toWireDecimal(version.compulsoryCredits),
      declaredElective: toWireDecimal(version.electiveCredits),
      requiredIsPartial,
    },
    byBlock: buckets(
      version.items,
      (item) => item.blockSymbol ?? '',
      (key) => (key ? (blockNames.get(key) ?? key) : NO_BLOCK_LABEL),
      (a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)),
    ),
    bySemester: buckets(
      version.items,
      (item) => String(item.plannedSemester),
      (key) => `Học kỳ ${key}`,
      (a, b) => Number(a) - Number(b),
    ),
    byCourseType: buckets(
      version.items,
      (item) => item.courseType,
      (key) => COURSE_TYPE_LABELS[key] ?? key,
      (a, b) => typeOrder.indexOf(a) - typeOrder.indexOf(b),
    ),
    electiveGroups: version.electiveGroups.map((group) => ({
      groupCode: group.groupCode,
      groupName: group.groupName,
      minCredits: group.minCredits ? toWireDecimal(group.minCredits) : null,
      minCourses: group.minCourses,
      offeredCredits: toWireDecimal(
        sum(
          version.items
            .filter((item) => item.electiveGroupCode === group.groupCode)
            .map((item) => item.credits),
        ),
      ),
    })),
  };
}
