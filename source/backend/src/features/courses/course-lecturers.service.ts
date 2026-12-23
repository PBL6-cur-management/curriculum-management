import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  CourseStatus,
  SubjectGroupMemberRole,
  UserStatus,
} from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import {
  courseDetailScopeWhere,
  resolveRoleResourceScope,
} from '../../shared/authz/role-resource-scope.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { COMMON_ERRORS } from '../../shared/exception/error-codes.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { activeMembershipWhere } from '../../shared/subject-groups/active-membership.js';
import { todayDate } from '../../shared/time/today.js';
import {
  AddCourseLecturerDto,
  COURSE_LECTURER_SELECT,
  CourseLecturerCandidateDto,
  CourseLecturerDto,
  toCourseLecturerDto,
  UpdateCourseLecturerDto,
} from './course-lecturers.dto.js';
import { COURSE_ERRORS } from './courses.errors.js';

export const COURSE_LECTURER_ERRORS = {
  LECTURER_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    code: 'LECTURER_NOT_FOUND',
    message: 'Không tìm thấy tài khoản giảng viên đang hoạt động.',
  },
  ASSIGNMENT_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    code: 'COURSE_LECTURER_NOT_FOUND',
    message: 'Giảng viên này chưa được phân công giảng dạy học phần.',
  },
  ALREADY_ASSIGNED: {
    status: HttpStatus.CONFLICT,
    code: 'COURSE_LECTURER_EXISTS',
    message: 'Giảng viên đã có trong danh sách giảng dạy học phần này.',
  },
} as const;

@Injectable()
export class CourseLecturersService {
  private readonly logger = new Logger(CourseLecturersService.name);

  constructor(private readonly prisma: PrismaService) {}

  async canManage(
    course: { ownerGroupId: string | null },
    access: AccessContext,
  ): Promise<boolean> {
    if (access.hasRole('R1') || access.has(PERMISSIONS.ORG_UNIT_MANAGE)) {
      return true;
    }
    if (!course.ownerGroupId) {
      return false;
    }
    if (!access.hasRole('R4')) {
      return false;
    }
    const coord = await this.prisma.subjectGroupMember.findFirst({
      where: {
        subjectGroupId: course.ownerGroupId,
        lecturerId: access.userId,
        memberRole: SubjectGroupMemberRole.COORDINATOR,
        ...activeMembershipWhere(todayDate()),
      },
      select: { id: true },
    });
    return coord !== null;
  }

  async list(
    courseId: string,
    access?: AccessContext,
  ): Promise<CourseLecturerDto[]> {
    const scope =
      access && access.activeRoleCode !== null
        ? courseDetailScopeWhere(
            await resolveRoleResourceScope(this.prisma, access),
          )
        : undefined;
    const course = await this.prisma.course.findUnique({
      where: { id: courseId, ...(scope && { AND: [scope] }) },
      select: { id: true, status: true },
    });
    if (
      !course ||
      (course.status === CourseStatus.CANCELLED &&
        access &&
        !access.has(PERMISSIONS.COURSE_EDIT))
    ) {
      throw new AppException(COURSE_ERRORS.COURSE_NOT_FOUND);
    }
    return this.assignments(courseId, access);
  }

  private async assignments(courseId: string, access?: AccessContext) {
    const rows = await this.prisma.courseLecturer.findMany({
      where: { courseId },
      select: COURSE_LECTURER_SELECT,
      orderBy: [{ isPrimary: 'desc' }, { lecturer: { fullName: 'asc' } }],
    });
    return rows.map((row) => toCourseLecturerDto(row, access?.isPublicDemo));
  }

  async searchCandidates(
    courseId: string,
    q: string | undefined,
    access: AccessContext,
  ): Promise<CourseLecturerCandidateDto[]> {
    await this.requireManageableCourse(courseId, access);
    const search = q?.trim();
    const candidates = await this.prisma.user.findMany({
      where: {
        status: UserStatus.ACTIVE,
        roleAssignments: {
          none: { revokedAt: null, role: { roleCode: 'R6' } },
        },
        courseTeachingAssignments: { none: { courseId } },
        ...(search && {
          OR: [
            { fullName: { contains: search, mode: 'insensitive' } },
            { userCode: { contains: search, mode: 'insensitive' } },
            ...(access.isPublicDemo
              ? []
              : [
                  {
                    username: {
                      contains: search,
                      mode: 'insensitive' as const,
                    },
                  },
                  { email: { contains: search, mode: 'insensitive' as const } },
                ]),
          ],
        }),
      },
      select: {
        id: true,
        userCode: true,
        fullName: true,
        username: true,
        email: true,
        orgUnit: { select: { id: true, unitCode: true, unitName: true } },
      },
      orderBy: { fullName: 'asc' },
      take: 30,
    });
    return access.isPublicDemo
      ? candidates.map((row) => ({
          ...row,
          username: row.userCode,
          email: null,
        }))
      : candidates;
  }

  async add(
    courseId: string,
    dto: AddCourseLecturerDto,
    access: AccessContext,
  ): Promise<CourseLecturerDto[]> {
    const course = await this.requireManageableCourse(courseId, access);
    const lecturer = await this.prisma.user.findUnique({
      where: { id: dto.lecturerId },
      select: {
        id: true,
        status: true,
        roleAssignments: {
          where: { revokedAt: null, role: { roleCode: 'R6' } },
          select: { id: true },
          take: 1,
        },
      },
    });
    if (
      !lecturer ||
      lecturer.status !== UserStatus.ACTIVE ||
      lecturer.roleAssignments.length > 0
    ) {
      throw new AppException(COURSE_LECTURER_ERRORS.LECTURER_NOT_FOUND);
    }
    const existing = await this.prisma.courseLecturer.findUnique({
      where: {
        courseId_lecturerId: { courseId: course.id, lecturerId: lecturer.id },
      },
      select: { id: true },
    });
    if (existing) {
      throw new AppException(COURSE_LECTURER_ERRORS.ALREADY_ASSIGNED);
    }
    const makePrimary = dto.isPrimary === true;
    await this.prisma.$transaction(async (tx) => {
      if (makePrimary) {
        await tx.courseLecturer.updateMany({
          where: { courseId: course.id, isPrimary: true },
          data: { isPrimary: false },
        });
      }
      await tx.courseLecturer.create({
        data: {
          courseId: course.id,
          lecturerId: lecturer.id,
          isPrimary: makePrimary,
          assignedById: access.userId,
        },
      });
    });
    this.logger.log(
      `Assigned lecturer ${lecturer.id} (primary=${makePrimary}) to course ${course.id} by ${access.userId}`,
    );
    return this.assignments(course.id, access);
  }

  async update(
    courseId: string,
    lecturerId: string,
    dto: UpdateCourseLecturerDto,
    access: AccessContext,
  ): Promise<CourseLecturerDto[]> {
    const course = await this.requireManageableCourse(courseId, access);
    const existing = await this.prisma.courseLecturer.findUnique({
      where: { courseId_lecturerId: { courseId: course.id, lecturerId } },
      select: { id: true },
    });
    if (!existing) {
      throw new AppException(COURSE_LECTURER_ERRORS.ASSIGNMENT_NOT_FOUND);
    }
    await this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) {
        await tx.courseLecturer.updateMany({
          where: { courseId: course.id, isPrimary: true },
          data: { isPrimary: false },
        });
      }
      await tx.courseLecturer.update({
        where: { id: existing.id },
        data: { isPrimary: dto.isPrimary },
      });
    });
    this.logger.log(
      `Updated lecturer ${lecturerId} (primary=${dto.isPrimary}) on course ${course.id} by ${access.userId}`,
    );
    return this.assignments(course.id, access);
  }

  async remove(
    courseId: string,
    lecturerId: string,
    access: AccessContext,
  ): Promise<CourseLecturerDto[]> {
    const course = await this.requireManageableCourse(courseId, access);
    const deleted = await this.prisma.courseLecturer.deleteMany({
      where: { courseId: course.id, lecturerId },
    });
    if (deleted.count === 0) {
      throw new AppException(COURSE_LECTURER_ERRORS.ASSIGNMENT_NOT_FOUND);
    }
    this.logger.log(
      `Removed lecturer ${lecturerId} from course ${course.id} by ${access.userId}`,
    );
    return this.assignments(course.id, access);
  }

  private async requireManageableCourse(
    courseId: string,
    access: AccessContext,
  ) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, ownerGroupId: true, status: true },
    });
    if (!course) {
      throw new AppException(COURSE_ERRORS.COURSE_NOT_FOUND);
    }
    if (course.status === CourseStatus.CANCELLED) {
      throw new AppException(COURSE_ERRORS.COURSE_CANCELLED);
    }
    if (!(await this.canManage(course, access))) {
      throw new AppException({
        ...COMMON_ERRORS.PERMISSION_DENIED,
        message:
          'Chỉ Điều phối nhóm chuyên môn phụ trách học phần hoặc Phòng Đào tạo và Bảo đảm chất lượng mới được phân công giảng viên.',
      });
    }
    return course;
  }
}
