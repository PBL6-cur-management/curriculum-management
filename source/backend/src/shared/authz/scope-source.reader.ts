import { Injectable } from '@nestjs/common';
import {
  ScopeSource,
  SubjectGroupMemberRole,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { activeDirectorWhere } from '../programs/active-director.js';
import { activeMembershipWhere } from '../subject-groups/active-membership.js';
import { PERMISSIONS, type PermissionCode } from './permission-codes.js';
import { AccessContext, type ScopeTarget } from './access-context.js';

@Injectable()
export class ScopeSourceReader {
  constructor(private readonly prisma: PrismaService) {}

  async activeTargets(
    source: Exclude<ScopeSource, 'NONE'>,
    userId: string,
    today: Date,
  ): Promise<ScopeTarget> {
    switch (source) {
      case ScopeSource.PROGRAM_DIRECTOR:
        return { programIds: await this.directedProgramIds(userId, today) };
      case ScopeSource.SUBJECT_GROUP_COORDINATOR:
        return {
          subjectGroupIds: await this.activeGroupIds(
            userId,
            today,
            SubjectGroupMemberRole.COORDINATOR,
          ),
        };
      case ScopeSource.SUBJECT_GROUP_MEMBER:
        return { subjectGroupIds: await this.activeGroupIds(userId, today) };
    }
  }

  // The request command has one immutable course target. Resolve its program membership
  // by exact course id (creation) or by the author's stored draft (submit/rebase).
  async forCourseProposal(
    access: AccessContext,
    target: { courseId: string } | { requestId: string },
  ): Promise<AccessContext> {
    const programIds = access.assignments.flatMap((a) =>
      a.roleCode === 'R3' && !a.scope.all ? [...a.scope.programIds] : [],
    );
    if (!programIds.length) return access;
    const item = await this.prisma.curriculumItem.findFirst({
      where: {
        version: { programId: { in: programIds }, sourceRequestId: null },
        ...('courseId' in target
          ? { courseId: target.courseId }
          : {
              course: {
                changeRequests: {
                  some: {
                    id: target.requestId,
                    createdById: access.userId,
                    status: 'DRAFT',
                    targetType: 'COURSE',
                  },
                },
              },
            }),
      },
      select: {
        version: { select: { programId: true } },
        course: { select: { ownerFacultyId: true, ownerGroupId: true } },
      },
    });
    if (!item) return access;
    return new CourseProposalAccess(
      access,
      item.course,
      item.version.programId,
    );
  }

  private async directedProgramIds(
    directorId: string,
    today: Date,
  ): Promise<string[]> {
    const rows = await this.prisma.programDirectorAssignment.findMany({
      where: { directorId, ...activeDirectorWhere(today) },
      select: { programId: true },
      distinct: ['programId'],
    });
    return rows.map((row) => row.programId);
  }

  private async activeGroupIds(
    lecturerId: string,
    today: Date,
    memberRole?: SubjectGroupMemberRole,
  ): Promise<string[]> {
    const rows = await this.prisma.subjectGroupMember.findMany({
      where: {
        lecturerId,
        ...(memberRole && { memberRole }),
        ...activeMembershipWhere(today),
      },
      select: { subjectGroupId: true },
      distinct: ['subjectGroupId'],
    });
    const ids = new Set(rows.map((row) => row.subjectGroupId));
    // Lecturers assigned to teach a course (primary or co-lecturer) also derive member access to its group.
    if (!memberRole && this.prisma.courseLecturer?.findMany) {
      const teaching = await this.prisma.courseLecturer.findMany({
        where: { lecturerId, course: { ownerGroupId: { not: null } } },
        select: { course: { select: { ownerGroupId: true } } },
      });
      for (const row of teaching) {
        if (row.course.ownerGroupId) ids.add(row.course.ownerGroupId);
      }
    }
    return [...ids];
  }
}

// The request resolver passes only faculty and group into modeFor. Enrich that one
// command's syllabus checks without granting faculty/group scope to the director.
class CourseProposalAccess extends AccessContext {
  constructor(
    access: AccessContext,
    private readonly course: {
      ownerFacultyId: string;
      ownerGroupId: string | null;
    },
    private readonly programId: string,
  ) {
    super(
      access.userId,
      access.assignments,
      access.activeRoleCode,
      access.allRoles,
      access.isPublicDemo,
    );
  }

  override modeFor(code: PermissionCode, target: ScopeTarget) {
    if (
      (code === PERMISSIONS.SYLLABUS_EDIT ||
        code === PERMISSIONS.GRADING_FORMULA_EDIT ||
        code === PERMISSIONS.CLO_EDIT) &&
      target.programIds === undefined &&
      target.orgUnitIds?.length === 1 &&
      target.orgUnitIds[0] === this.course.ownerFacultyId &&
      target.subjectGroupIds?.length === (this.course.ownerGroupId ? 1 : 0) &&
      (target.subjectGroupIds[0] ?? null) === this.course.ownerGroupId
    ) {
      return super.modeFor(code, { ...target, programIds: [this.programId] });
    }
    return super.modeFor(code, target);
  }
}
