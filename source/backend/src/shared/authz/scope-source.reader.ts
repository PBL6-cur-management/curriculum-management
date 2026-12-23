import { Injectable } from '@nestjs/common';
import {
  ScopeSource,
  SubjectGroupMemberRole,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { activeDirectorWhere } from '../programs/active-director.js';
import { activeMembershipWhere } from '../subject-groups/active-membership.js';
import type { ScopeTarget } from './access-context.js';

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
