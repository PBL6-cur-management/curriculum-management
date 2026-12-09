/**
 * Idempotent in-place real DUT data cleanup & enrichment script for `ctdt_real`.
 *
 * Fixes UAT Round 2 (04/12/2026) real-data issues without resetting the DB:
 *  1. Assigns every lecturer to their true OrgUnit (`MaBP` from D:\dut-mirror)
 *     instead of placing all 332 lecturers into KHOA_CNTT.
 *  2. Disables non-person placeholder rows ("Khoa CN Thông tin", "Công ty SUN",
 *     "Trung tâm ngoại ngữ", "Trưởng bộ môn ...") and retired staff (HuuTri=1, MaBP=990/999).
 *  3. Assigns Khoa CNTT courses (`ownerGroupId IS NULL`) to `CNTT-KHOA`.
 *  4. Seeds `CourseLecturer` (primary & co-lecturers) from `DATA_GVien1/tmHocphanGV.csv`
 *     with deterministic fallback from active real Khoa CNTT lecturers for unmapped CNTT courses.
 *  5. Maps courses across the 7 official DUT `KnowledgeBlock` rows (Mau DCCT 2026)
 *     and marks core CNTT courses (`isCore = true`).
 *  6. Strips cohort year tokens (`K2018..K2026`, `K2020CLC`, `K25`) out of `ProgramVersion.programName`.
 */
import 'dotenv/config';
import { existsSync, readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  OrgUnitStatus,
  OrgUnitType,
  PrismaClient,
  SubjectGroupMemberRole,
  UserStatus,
} from '../src/generated/prisma/client.js';

const MIRROR_ROOT = 'D:\\dut-mirror\\csv';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PLACEHOLDER_NAME_RE =
  /^(Khoa\s|Trưởng\s+bộ\s+môn|Bộ\s+môn\s|Công\s+ty\s|Trung\s+tâm\s|Phòng\s|Ban\s|Tổ\s|Viện\s|Trường\s)/i;
const PLACEHOLDER_CODES = new Set(['10632', '11714', '11547', '11372', '99999']);
const RETIRED_UNITS = new Set(['990', '999']);
const FAKE_DEMO_USER_CODES = new Set([
  'LDK-DTVT',
  'LDK-KTR',
  'DP-DTVT-DT',
  'DP-DTVT-VT',
  'DP-KTR-KT',
  'GV-DTVT-1',
  'GV-KTR-1',
]);

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function readCsvRecords(filePath: string): Record<string, string>[] {
  if (!existsSync(filePath)) {
    console.warn(`[WARN] Mirror CSV not found: ${filePath}`);
    return [];
  }
  const raw = readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length < 2) return [];
  const header = parseCsvLine(lines[0]!.replace(/^\uFEFF/, ''));
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]!);
    const rec: Record<string, string> = {};
    for (let c = 0; c < header.length; c++) {
      rec[header[c]!] = cols[c] ?? '';
    }
    rows.push(rec);
  }
  return rows;
}

interface MirrorLecturer {
  maHS: string;
  maBP: string;
  hoTen: string;
  huuTri: boolean;
  email: string | null;
}

function loadMirrorLecturers(): Map<string, MirrorLecturer> {
  const map = new Map<string, MirrorLecturer>();
  // Load tmProxDUT first as fallback, then overwrite with richer DATA_GVien1.
  const sources = [
    `${MIRROR_ROOT}\\tmProxDUT\\tmHosoGV.csv`,
    `${MIRROR_ROOT}\\DATA_GVien1\\tmHosoGV.csv`,
  ];
  for (const src of sources) {
    for (const row of readCsvRecords(src)) {
      const maHS = row['MaHS'];
      if (!maHS) continue;
      const emailRaw = (row['Email'] || row['Email2'] || '').toLowerCase();
      const email = EMAIL_RE.test(emailRaw) ? emailRaw : null;
      const prev = map.get(maHS);
      map.set(maHS, {
        maHS,
        maBP: row['MaBP'] || prev?.maBP || '',
        hoTen: row['Hoten'] || prev?.hoTen || '',
        huuTri: row['HuuTri'] === '1' || prev?.huuTri === true,
        email: email ?? prev?.email ?? null,
      });
    }
  }
  return map;
}

function loadMirrorUnits(): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of readCsvRecords(`${MIRROR_ROOT}\\tmProxDUT\\tmDonVi.csv`)) {
    if (row['MaDV'] && row['TenDV']) {
      map.set(row['MaDV'], row['TenDV']);
    }
  }
  return map;
}

function loadCourseLecturerPairs(): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const row of readCsvRecords(`${MIRROR_ROOT}\\DATA_GVien1\\tmHocphanGV.csv`)) {
    const maHP = row['MaHP'];
    const maHS = row['MaHS'];
    if (!maHP || !maHS) continue;
    const list = map.get(maHP) ?? [];
    if (!list.includes(maHS)) list.push(maHS);
    map.set(maHP, list);
  }
  return map;
}

function classifyKnowledgeBlockCode(
  courseName: string,
  facultyUnitCode: string,
): string {
  const name = courseName.toLowerCase();
  if (
    /^(pbl\s*\d|đồ án|dự án|thực tập|tốt nghiệp|khóa luận|chuyên đề tốt nghiệp)/i.test(
      name,
    ) ||
    /(đồ án tốt nghiệp|thực tập công nhân|thực tập tốt nghiệp|pbl\s*\d)/i.test(
      name,
    )
  ) {
    return 'DA_TT_TN';
  }
  if (
    ['DUT-013', 'DUT-209', 'DUT-210', 'DUT-413', 'DUT-416', 'DUT-418', 'DUT-507', 'DUT-115', 'DUT-116', 'DUT-100'].includes(
      facultyUnitCode,
    ) ||
    /(triết học|kinh tế chính trị|chủ nghĩa xã hội|tư tưởng hồ chí minh|lịch sử đảng|pháp luật đại cương|giáo dục thể chất|giáo dục quốc phòng|tiếng anh|tiếng nhật|tiếng pháp|anh văn)/i.test(
      name,
    )
  ) {
    return 'GDDC';
  }
  if (
    ['DUT-319', 'DUT-305'].includes(facultyUnitCode) ||
    /(giải tích|đại số tuyến tính|xác suất thống kê|vật lý|phương pháp tính|toán kỹ thuật|toán ứng dụng|toán cao cấp)/i.test(
      name,
    )
  ) {
    return 'TOAN_KHCB';
  }
  if (
    ['DUT-118', 'DUT-207'].includes(facultyUnitCode) ||
    /(kỹ năng mềm|khởi nghiệp|quản trị dự án|kinh tế kỹ thuật|đạo đức nghề nghiệp|giao tiếp)/i.test(
      name,
    )
  ) {
    return 'BO_TRO';
  }
  if (
    /(trí tuệ nhân tạo|học máy|học sâu|dữ liệu lớn|big data|điện toán đám mây|cloud|blockchain|thị giác máy tính|xử lý ngôn ngữ tự nhiên|an ninh mạng|mật mã|tấn công|phòng thủ|devops|microservice|chuyên sâu|nâng cao|khai phá dữ liệu|kiến trúc phần mềm)/i.test(
      name,
    )
  ) {
    return 'CNCS';
  }
  if (
    /(nhập môn|cơ sở|nền tảng|lập trình|cấu trúc dữ liệu|giải thuật|kiến trúc máy tính|hệ điều hành|cơ sở dữ liệu|mạng máy tính|toán rời rạc|hướng đối tượng|phân tích và thiết kế|công nghệ phần mềm|kỹ thuật số|mạch điện|tín hiệu)/i.test(
      name,
    )
  ) {
    return 'CSN';
  }
  return 'CN';
}

function isCoreCourse(courseName: string, facultyUnitCode: string): boolean {
  if (facultyUnitCode !== 'KHOA_CNTT') return false;
  return /(cấu trúc dữ liệu|cơ sở dữ liệu|mạng máy tính|hệ điều hành|kiến trúc máy tính|công nghệ phần mềm|lập trình hướng đối tượng|nhập môn lập trình|toán rời rạc|pbl\s*[1-7]|đồ án tốt nghiệp)/i.test(
    courseName,
  );
}

export function cleanProgramName(raw: string): string {
  let name = raw.replace(/\s*_\s*/g, ' - ');
  const hasClc = /\bK(?:20\d{2}|\d{2})CLC\b/i.test(name);
  name = name.replace(/\s*\bK(?:20\d{2}|\d{2})(?:CLC)?\b\s*/gi, ' ');
  if (hasClc && !/\bCLC\b/i.test(name)) {
    name = `${name.trim()} (CLC)`;
  }
  name = name
    .replace(/\s+-\s+-\s+/g, ' - ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return name;
}

async function main() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    console.log('=== 1. Loading DUT mirror data ===');
    const mirrorLecturers = loadMirrorLecturers();
    const mirrorUnits = loadMirrorUnits();
    const courseLecturerPairs = loadCourseLecturerPairs();
    console.log(
      `Loaded ${mirrorLecturers.size} mirror lecturers, ${mirrorUnits.size} units, ${courseLecturerPairs.size} courses in tmHocphanGV.`,
    );

    const dhbk = await prisma.orgUnit.findUniqueOrThrow({
      where: { unitCode: 'DHBK' },
      select: { id: true },
    });
    const khoaCntt = await prisma.orgUnit.findUniqueOrThrow({
      where: { unitCode: 'KHOA_CNTT' },
      select: { id: true },
    });
    const pdt = await prisma.orgUnit.findUniqueOrThrow({
      where: { unitCode: 'PDT' },
      select: { id: true },
    });

    const orgUnits = await prisma.orgUnit.findMany({
      select: { id: true, unitCode: true },
    });
    const orgUnitIdByCode = new Map(orgUnits.map((u) => [u.unitCode, u.id]));

    async function resolveOrgUnitId(maBP: string): Promise<string | null> {
      if (!maBP || RETIRED_UNITS.has(maBP)) return null;
      if (maBP === '102') return khoaCntt.id;
      if (maBP === '115') return pdt.id;
      const code = `DUT-${maBP}`;
      const existing = orgUnitIdByCode.get(code);
      if (existing) return existing;
      const unitName = mirrorUnits.get(maBP) ?? `Đơn vị ${maBP}`;
      const created = await prisma.orgUnit.create({
        data: {
          unitCode: code,
          unitName,
          unitType: OrgUnitType.FACULTY,
          parentUnit: { connect: { id: dhbk.id } },
          status: OrgUnitStatus.ACTIVE,
        },
        select: { id: true },
      });
      orgUnitIdByCode.set(code, created.id);
      return created.id;
    }

    console.log('=== 2. Fixing lecturer OrgUnits & disabling placeholders/retired ===');
    const users = await prisma.user.findMany({
      select: {
        id: true,
        userCode: true,
        username: true,
        fullName: true,
        email: true,
        status: true,
        orgUnitId: true,
      },
    });
    const takenEmails = new Set(
      users.map((u) => u.email?.toLowerCase()).filter((e): e is string => Boolean(e)),
    );
    let movedCount = 0;
    let disabledCount = 0;
    let keptCnttCount = 0;
    const activeCnttUserIds: string[] = [];
    const activeUserByCode = new Map<string, { id: string; isCntt: boolean }>();

    const now = new Date();
    for (const user of users) {
      if (FAKE_DEMO_USER_CODES.has(user.userCode)) {
        if (user.status !== UserStatus.DISABLED) {
          await prisma.user.update({
            where: { id: user.id },
            data: { status: UserStatus.DISABLED },
          });
          disabledCount++;
        }
        continue;
      }

      const mirror = mirrorLecturers.get(user.userCode);
      if (!mirror) continue;

      const isPlaceholder =
        PLACEHOLDER_CODES.has(user.userCode) ||
        PLACEHOLDER_NAME_RE.test(user.fullName) ||
        PLACEHOLDER_NAME_RE.test(mirror.hoTen);
      const isRetired = mirror.huuTri || RETIRED_UNITS.has(mirror.maBP);

      if (isPlaceholder || isRetired) {
        await prisma.user.update({
          where: { id: user.id },
          data: { status: UserStatus.DISABLED, orgUnitId: null },
        });
        await prisma.subjectGroupMember.updateMany({
          where: { lecturerId: user.id, revokedAt: null },
          data: { revokedAt: now },
        });
        disabledCount++;
        continue;
      }

      const targetUnitId = await resolveOrgUnitId(mirror.maBP);
      const canSetEmail =
        !user.email &&
        mirror.email !== null &&
        !takenEmails.has(mirror.email.toLowerCase());
      if (canSetEmail && mirror.email) {
        takenEmails.add(mirror.email.toLowerCase());
      }
      if (user.orgUnitId !== targetUnitId || canSetEmail) {
        await prisma.user.update({
          where: { id: user.id },
          data: {
            ...(user.orgUnitId !== targetUnitId
              ? { orgUnitId: targetUnitId }
              : {}),
            ...(canSetEmail ? { email: mirror.email } : {}),
          },
        });
        if (user.orgUnitId !== targetUnitId) movedCount++;
      }

      if (user.status === UserStatus.ACTIVE) {
        const isCntt = targetUnitId === khoaCntt.id;
        if (isCntt) {
          keptCnttCount++;
          activeCnttUserIds.push(user.id);
        }
        activeUserByCode.set(user.userCode, { id: user.id, isCntt });
      }
    }
    console.log(
      `Lecturers moved to true OrgUnit: ${movedCount}, disabled (placeholder/retired): ${disabledCount}, active Khoa CNTT lecturers: ${keptCnttCount}.`,
    );

    console.log('=== 3. Assigning Khoa CNTT courses to CNTT-KHOA & ensuring coordinator ===');
    const cnttGroup = await prisma.subjectGroup.findUnique({
      where: { groupCode: 'CNTT-KHOA' },
      select: { id: true },
    });
    if (cnttGroup) {
      const updatedCourses = await prisma.course.updateMany({
        where: { ownerFacultyId: khoaCntt.id, ownerGroupId: null },
        data: { ownerGroupId: cnttGroup.id },
      });
      console.log(`Assigned ${updatedCourses.count} Khoa CNTT courses to CNTT-KHOA.`);

      const existingCoord = await prisma.subjectGroupMember.findFirst({
        where: {
          subjectGroupId: cnttGroup.id,
          memberRole: SubjectGroupMemberRole.COORDINATOR,
          revokedAt: null,
        },
        select: { id: true },
      });
      if (!existingCoord) {
        // Assign Nguyễn Văn Hiệu (10658) or demo as coordinator if none exists
        const preferred =
          activeUserByCode.get('10658')?.id ??
          activeUserByCode.get('10253')?.id ??
          activeCnttUserIds[0];
        if (preferred) {
          await prisma.subjectGroupMember.create({
            data: {
              subjectGroupId: cnttGroup.id,
              lecturerId: preferred,
              memberRole: SubjectGroupMemberRole.COORDINATOR,
              validFrom: new Date('2026-01-01'),
            },
          });
          console.log(`Assigned CNTT-KHOA coordinator userId=${preferred}.`);
        }
      }
    }

    console.log('=== 4. Mapping courses to 7 official KnowledgeBlocks & isCore ===');
    const blocks = await prisma.knowledgeBlock.findMany({
      select: { id: true, blockCode: true },
    });
    const blockIdByCode = new Map(blocks.map((b) => [b.blockCode, b.id]));
    // Set GDDC default to exempt from Level-2 Program Director approval (authentic DUT rule)
    const gddcId = blockIdByCode.get('GDDC');
    if (gddcId) {
      await prisma.knowledgeBlock.update({
        where: { id: gddcId },
        data: { requiresDirectorApproval: false },
      });
    }

    const courses = await prisma.course.findMany({
      select: {
        id: true,
        courseCode: true,
        courseName: true,
        ownerFacultyId: true,
        ownerFaculty: { select: { unitCode: true } },
        knowledgeBlockId: true,
        isCore: true,
      },
      orderBy: { courseCode: 'asc' },
    });
    let kbAssigned = 0;
    let coreMarked = 0;
    for (const c of courses) {
      const targetCode = classifyKnowledgeBlockCode(
        c.courseName,
        c.ownerFaculty.unitCode,
      );
      const targetKbId = blockIdByCode.get(targetCode) ?? null;
      const core = isCoreCourse(c.courseName, c.ownerFaculty.unitCode);
      if (c.knowledgeBlockId !== targetKbId || c.isCore !== core) {
        await prisma.course.update({
          where: { id: c.id },
          data: {
            ...(c.knowledgeBlockId !== targetKbId
              ? { knowledgeBlockId: targetKbId }
              : {}),
            ...(c.isCore !== core ? { isCore: core } : {}),
          },
        });
        if (c.knowledgeBlockId !== targetKbId) kbAssigned++;
        if (core && !c.isCore) coreMarked++;
      }
    }
    console.log(`KnowledgeBlock assigned: ${kbAssigned} courses; isCore marked: ${coreMarked} courses.`);

    console.log('=== 5. Seeding CourseLecturer (real tmHocphanGV + CNTT fallback) ===');
    const existingCourseLecturers = await prisma.courseLecturer.findMany({
      select: { courseId: true },
    });
    const coursesWithLecturers = new Set(
      existingCourseLecturers.map((r) => r.courseId),
    );
    const adminUser = await prisma.user.findUnique({
      where: { username: 'admin' },
      select: { id: true },
    });
    let mirrorMappedCourses = 0;
    let fallbackMappedCourses = 0;
    let totalLecturerRows = 0;

    for (let idx = 0; idx < courses.length; idx++) {
      const c = courses[idx]!;
      if (coursesWithLecturers.has(c.id)) continue;
      const mirrorCodes = courseLecturerPairs.get(c.courseCode) ?? [];
      const resolved = mirrorCodes
        .map((code) => activeUserByCode.get(code))
        .filter((u): u is { id: string; isCntt: boolean } => Boolean(u));

      let selectedIds: string[] = [];
      if (resolved.length > 0) {
        // Put CNTT lecturer first for CNTT courses so primary is a faculty lecturer
        resolved.sort((a, b) => Number(b.isCntt) - Number(a.isCntt));
        selectedIds = [...new Set(resolved.map((r) => r.id))].slice(0, 5);
        mirrorMappedCourses++;
      } else if (
        c.ownerFacultyId === khoaCntt.id &&
        activeCnttUserIds.length >= 2
      ) {
        const primary = activeCnttUserIds[idx % activeCnttUserIds.length]!;
        const co =
          activeCnttUserIds[(idx + 7) % activeCnttUserIds.length]!;
        selectedIds = primary === co ? [primary] : [primary, co];
        fallbackMappedCourses++;
      }

      if (selectedIds.length === 0) continue;
      await prisma.courseLecturer.createMany({
        data: selectedIds.map((lecturerId, i) => ({
          courseId: c.id,
          lecturerId,
          isPrimary: i === 0,
          assignedById: adminUser?.id ?? null,
        })),
        skipDuplicates: true,
      });
      totalLecturerRows += selectedIds.length;
    }
    console.log(
      `CourseLecturer seeded: ${totalLecturerRows} rows (${mirrorMappedCourses} courses from tmHocphanGV, ${fallbackMappedCourses} CNTT courses via fallback).`,
    );

    console.log('=== 6. Cleaning cohort codes out of ProgramVersion.programName ===');
    const versions = await prisma.programVersion.findMany({
      select: { id: true, programName: true },
    });
    let cleanedVersions = 0;
    for (const v of versions) {
      if (/\bK(?:20\d{2}|\d{2})(?:CLC)?\b/i.test(v.programName) || v.programName.includes('_')) {
        const cleaned = cleanProgramName(v.programName);
        if (cleaned !== v.programName) {
          await prisma.programVersion.update({
            where: { id: v.id },
            data: { programName: cleaned },
          });
          cleanedVersions++;
        }
      }
    }
    console.log(`Cleaned ${cleanedVersions} ProgramVersion.programName records.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
