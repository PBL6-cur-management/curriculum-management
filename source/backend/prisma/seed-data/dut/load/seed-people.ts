import { writeFileSync } from 'node:fs';
import {
  SubjectGroupMemberRole,
  UserStatus,
  type PrismaClient,
} from '../../../../src/generated/prisma/client.js';
import { PasswordService } from '../../../../src/shared/password/password.service.js';
import { generateTemporaryPassword } from '../../../../src/shared/password/temporary-password.js';
import { todayDate } from '../../../../src/shared/time/today.js';
import type { DutProgramsFile } from '../dut-data.js';
import {
  PEOPLE_DATA_FILES,
  privateDataUrl,
  type DutLecturer,
  type DutStudent,
} from '../people-data.js';
import type { CatalogSeedResult } from './seed-catalog.js';

// Interim subject groups until the Khoa sends its real ones: the faculty's own staff and everyone who
// teaches here from elsewhere. Archived staff (990) get a disabled account and no group.
export const DUT_STAFF_GROUPS = {
  FACULTY: {
    groupCode: 'CNTT-KHOA',
    groupName: 'Giảng viên Khoa Công nghệ Thông tin',
  },
  VISITING: {
    groupCode: 'CNTT-THINHGIANG',
    groupName: 'Giảng viên thỉnh giảng',
  },
} as const;
const FACULTY_UNIT = '102';
const ARCHIVED_UNITS = new Set(['990', '999']);
const PLACEHOLDER_LECTURER_RE =
  /^(Khoa\s|Trưởng\s+bộ\s+môn|Bộ\s+môn\s|Công\s+ty\s|Trung\s+tâm\s|Phòng\s|Ban\s|Tổ\s|Viện\s|Trường\s)/i;
const PLACEHOLDER_STAFF_CODES = new Set([
  '10632',
  '11714',
  '11547',
  '11372',
  '99999',
]);

export interface PeopleSeedResult {
  lecturers: { created: number; skipped: number };
  credentialsFile: string | null;
}

async function seedLecturers(
  prisma: PrismaClient,
  lecturers: DutLecturer[],
  facultyId: string,
  result: PeopleSeedResult,
) {
  const today = todayDate();
  const groups = new Map<string, string>();
  for (const group of Object.values(DUT_STAFF_GROUPS)) {
    const row = await prisma.subjectGroup.upsert({
      where: { groupCode: group.groupCode },
      create: { ...group, facultyId },
      update: {},
      select: { id: true },
    });
    groups.set(group.groupCode, row.id);
  }
  const passwords = new PasswordService();
  const credentials: string[] = [
    'username,userCode,fullName,temporaryPassword',
  ];
  for (const lecturer of lecturers) {
    if (
      await prisma.user.findUnique({
        where: { userCode: lecturer.staffCode },
        select: { id: true },
      })
    ) {
      result.lecturers.skipped++;
      continue;
    }
    const username = lecturer.staffCode;
    const archived =
      ARCHIVED_UNITS.has(lecturer.unitCode) ||
      PLACEHOLDER_STAFF_CODES.has(lecturer.staffCode) ||
      PLACEHOLDER_LECTURER_RE.test(lecturer.fullName);
    const temporaryPassword = generateTemporaryPassword();
    const emailTaken =
      lecturer.email !== null &&
      (await prisma.user.findFirst({
        where: { email: lecturer.email },
        select: { id: true },
      })) !== null;
    const resolvedUnit =
      !archived && lecturer.unitCode && lecturer.unitCode !== FACULTY_UNIT
        ? await prisma.orgUnit.findUnique({
            where: { unitCode: `DUT-${lecturer.unitCode}` },
            select: { id: true },
          })
        : null;
    const user = await prisma.user.create({
      data: {
        username,
        userCode: lecturer.staffCode,
        fullName: lecturer.fullName,
        email: emailTaken ? null : lecturer.email,
        passwordHash: await passwords.hash(temporaryPassword),
        mustChangePassword: true,
        status: archived ? UserStatus.DISABLED : UserStatus.ACTIVE,
        orgUnitId: archived
          ? null
          : lecturer.unitCode === FACULTY_UNIT
            ? facultyId
            : (resolvedUnit?.id ?? null),
      },
      select: { id: true },
    });
    result.lecturers.created++;
    if (archived) continue;
    credentials.push(
      [
        username,
        lecturer.staffCode,
        `"${lecturer.fullName}"`,
        temporaryPassword,
      ].join(','),
    );
    const group =
      lecturer.unitCode === FACULTY_UNIT
        ? DUT_STAFF_GROUPS.FACULTY
        : DUT_STAFF_GROUPS.VISITING;
    await prisma.subjectGroupMember.create({
      data: {
        subjectGroupId: groups.get(group.groupCode)!,
        lecturerId: user.id,
        memberRole: SubjectGroupMemberRole.MEMBER,
        validFrom: today,
      },
    });
  }
  if (credentials.length > 1) {
    const file = privateDataUrl(PEOPLE_DATA_FILES.CREDENTIALS);
    writeFileSync(file, `${credentials.join('\n')}\n`);
    result.credentialsFile = file.pathname;
  }
}

export async function seedDutPeople(
  prisma: PrismaClient,
  input: {
    people: { lecturers: DutLecturer[]; students: DutStudent[] };
    programs: DutProgramsFile;
    openTermCode: string;
    facultyId: string;
    catalog: Pick<CatalogSeedResult, 'semesterIdsByLegacyCode' | 'cohortIds'>;
  },
): Promise<PeopleSeedResult> {
  const result: PeopleSeedResult = {
    lecturers: { created: 0, skipped: 0 },
    credentialsFile: null,
  };
  await seedLecturers(prisma, input.people.lecturers, input.facultyId, result);
  return result;
}
