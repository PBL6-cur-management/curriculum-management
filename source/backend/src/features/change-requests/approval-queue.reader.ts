import { Injectable } from '@nestjs/common';
import {
  ApprovalAction,
  ChangeRequestStatus,
  ProgramStatus,
  ProgramVersionStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { isAcademicOfficeHolder } from '../../shared/change-requests/academic-office.js';
import {
  coversFaculty,
  facultyLeadershipScope,
  facultyLeadershipStepScope,
} from '../../shared/change-requests/faculty-leadership.js';
import {
  approvalLevelForRole,
  isActionable,
} from '../../shared/change-requests/approval-rules.js';
import { APPROVAL_LEVEL } from '../../shared/change-requests/approval.constants.js';
import { maySelfApprove } from '../../shared/change-requests/self-approval.js';
import {
  facultyLeadershipGrants,
  grantFor,
  usableGrants,
  type UsableGrant,
} from '../../shared/change-requests/delegation-authority.js';
import { groupBy } from '../../shared/collections/group-by.js';
import { USER_REF_SELECT } from '../../shared/dtos/ref.dto.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { daysSince } from '../../shared/time/days-since.js';
import { todayDate } from '../../shared/time/today.js';
import type {
  ApprovalQueueItemDto,
  ApprovalQueueQueryDto,
} from './approval-queue.dto.js';

const QUEUE_REQUEST_FIELDS = {
  id: true,
  requestCode: true,
  title: true,
  requestType: true,
  status: true,
  submissionRound: true,
  levelEnteredAt: true,
  createdBy: { select: USER_REF_SELECT },
} as const satisfies Prisma.ChangeRequestSelect;

const QUEUE_STEP_SELECT = {
  approverId: true,
  submissionRound: true,
  approvalLevel: true,
  action: true,
  createdAt: true,
  forSubjectGroup: { select: { groupCode: true } },
  forProgram: { select: { programCode: true } },
  forFaculty: { select: { id: true, unitCode: true } },
  changeRequest: { select: QUEUE_REQUEST_FIELDS },
} as const satisfies Prisma.ApprovalStepSelect;
type QueueStepRow = Prisma.ApprovalStepGetPayload<{
  select: typeof QUEUE_STEP_SELECT;
}>;
// A row in the queue, with the grant behind it when the caller decides it for someone else (F-25).
type QueueStep = QueueStepRow & { grant: UsableGrant | null };

const ACTIVE_OR_PENDING_VERSIONS = [
  ProgramVersionStatus.ACTIVE,
  ProgramVersionStatus.PENDING,
];

const QUEUE_FINAL_SELECT = {
  ...QUEUE_REQUEST_FIELDS,
  targetCode: true,
  program: { select: { programCode: true } },
  subjectGroup: { select: { groupCode: true } },
  course: {
    select: {
      courseCode: true,
      ownerGroup: { select: { groupCode: true } },
      curriculumItems: {
        where: {
          version: {
            sourceRequestId: null,
            status: { in: ACTIVE_OR_PENDING_VERSIONS },
            program: { status: ProgramStatus.ACTIVE },
          },
        },
        select: {
          version: {
            select: { program: { select: { programCode: true } } },
          },
        },
      },
    },
  },
  steps: {
    select: {
      submissionRound: true,
      approvalLevel: true,
      createdAt: true,
      forProgram: { select: { programCode: true } },
      forSubjectGroup: { select: { groupCode: true } },
      forFaculty: { select: { unitCode: true } },
    },
  },
} as const satisfies Prisma.ChangeRequestSelect;
type QueueFinalRow = Prisma.ChangeRequestGetPayload<{
  select: typeof QUEUE_FINAL_SELECT;
}>;

type QueueRequest = QueueStep['changeRequest'];

// "Chờ tôi duyệt" (US-061): the caller's PENDING rows of the current round at the request's current level,
// plus requests in the faculty and academic-office pools. A Return leaves the previous round's rows inactive.
@Injectable()
export class ApprovalQueueReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(
    query: ApprovalQueueQueryDto,
    access: AccessContext,
  ): Promise<ApprovalQueueItemDto[]> {
    // Null keeps legacy multi-role and delegation behavior.
    const activeLevel =
      access.activeRoleCode == null
        ? undefined
        : approvalLevelForRole(access.activeRoleCode);
    const today = todayDate();
    const typeFilter = query.requestType
      ? { requestType: query.requestType }
      : {};
    // Candidates by SQL; "same round, request at this row's level" compares two tables, so it is checked in code.
    const grants = await usableGrants(this.prisma, access.userId, today);
    // FR-61: one's own requests never wait on oneself, except for the demo account, which may self-approve.
    const notMine = (await maySelfApprove(this.prisma, access.userId))
      ? {}
      : { createdById: { not: access.userId } };
    const ownNamed =
      activeLevel === undefined ||
      activeLevel === APPROVAL_LEVEL.COORDINATOR ||
      activeLevel === APPROVAL_LEVEL.DIRECTOR;
    const namedGrants = grants.filter(
      (grant) =>
        grant.scopeLevel === null ||
        grant.scopeLevel === APPROVAL_LEVEL.COORDINATOR ||
        grant.scopeLevel === APPROVAL_LEVEL.DIRECTOR,
    );
    const named =
      ownNamed || namedGrants.length
        ? await this.prisma.approvalStep.findMany({
            where: {
              ...(ownNamed &&
                !namedGrants.length &&
                activeLevel !== undefined && { approvalLevel: activeLevel }),
              approverId: {
                in: [
                  ...(ownNamed ? [access.userId] : []),
                  ...namedGrants.map((grant) => grant.delegatorId),
                ],
              },
              action: ApprovalAction.PENDING,
              changeRequest: {
                status: {
                  in: [
                    ChangeRequestStatus.PENDING_COORDINATOR,
                    ChangeRequestStatus.PENDING_DIRECTOR,
                  ],
                },
                ...notMine,
                ...typeFilter,
              },
            },
            select: QUEUE_STEP_SELECT,
          })
        : [];
    const rows = named.flatMap((step): QueueStep[] => {
      if (!isActionable(step, step.changeRequest)) return [];
      if (step.approverId === access.userId) {
        return activeLevel === undefined || step.approvalLevel === activeLevel
          ? [{ ...step, grant: null }]
          : [];
      }
      const grant = grantFor(grants, step.approverId, step.approvalLevel);
      return grant ? [{ ...step, grant }] : [];
    });
    const [ownFacultyScope, facultyGrants] = await Promise.all([
      activeLevel === undefined ||
      activeLevel === APPROVAL_LEVEL.FACULTY_LEADERSHIP
        ? facultyLeadershipScope(this.prisma, access.userId, today)
        : { all: false, facultyIds: [] },
      facultyLeadershipGrants(this.prisma, grants, today),
    ]);
    const facultyScope = facultyLeadershipStepScope([
      ownFacultyScope,
      ...facultyGrants.map(({ scope }) => scope),
    ]);
    const facultySteps = facultyScope
      ? await this.prisma.approvalStep.findMany({
          where: {
            ...facultyScope,
            approvalLevel: APPROVAL_LEVEL.FACULTY_LEADERSHIP,
            action: ApprovalAction.PENDING,
            changeRequest: {
              status: ChangeRequestStatus.PENDING_FACULTY_LEADERSHIP,
              ...notMine,
              ...typeFilter,
            },
          },
          select: QUEUE_STEP_SELECT,
        })
      : [];
    const facultyRows = facultySteps.flatMap((step): QueueStep[] => {
      if (!isActionable(step, step.changeRequest)) return [];
      const facultyId = step.forFaculty?.id ?? null;
      if (coversFaculty(ownFacultyScope, facultyId)) {
        return [{ ...step, grant: null }];
      }
      const match = facultyGrants.find(({ scope }) =>
        coversFaculty(scope, facultyId),
      );
      return match ? [{ ...step, grant: match.grant }] : [];
    });
    const finals =
      (activeLevel === undefined ||
        activeLevel === APPROVAL_LEVEL.ACADEMIC_OFFICE) &&
      (await isAcademicOfficeHolder(this.prisma, access.userId, today))
        ? await this.prisma.changeRequest.findMany({
            where: {
              status: ChangeRequestStatus.PENDING_ACADEMIC_OFFICE,
              ...notMine,
              ...typeFilter,
            },
            select: QUEUE_FINAL_SELECT,
          })
        : [];
    return [
      ...[
        ...groupBy(
          [...rows, ...facultyRows],
          (step) => step.changeRequest.id,
        ).values(),
      ].map((group) => toQueueItem(group, today)),
      ...finals.map((request) => toFinalQueueItem(request, today)),
    ].sort(
      (a, b) =>
        b.daysWaiting - a.daysWaiting ||
        a.requestCode.localeCompare(b.requestCode),
    );
  }
}

function base(request: QueueRequest, today: Date) {
  return {
    requestId: request.id,
    requestCode: request.requestCode,
    title: request.title,
    requestType: request.requestType,
    status: request.status,
    createdBy: request.createdBy,
    daysWaiting: request.levelEnteredAt
      ? daysSince(request.levelEnteredAt, today)
      : 0,
  };
}

// One person standing for two groups (or programs) has two rows for one request: one item, both codes.
function toQueueItem(group: QueueStep[], today: Date): ApprovalQueueItemDto {
  const first = group[0];
  const codes = group.flatMap((step) => {
    const code =
      step.forSubjectGroup?.groupCode ??
      step.forProgram?.programCode ??
      step.forFaculty?.unitCode;
    return code ? [code] : [];
  });
  return {
    ...base(first.changeRequest, today),
    approvalLevel: first.approvalLevel,
    standsFor: codes.length > 0 ? [...new Set(codes)].sort().join(', ') : null,
    submittedAt: first.createdAt.toISOString(),
    delegatedFor: [
      ...new Map(
        group.flatMap(({ grant }) =>
          grant
            ? [
                [
                  grant.id,
                  { delegationId: grant.id, delegator: grant.delegator },
                ] as const,
              ]
            : [],
        ),
      ).values(),
    ],
  };
}

function joinUniqueCodes(
  codes: readonly (string | null | undefined)[],
): string | null {
  const unique = [
    ...new Set(codes.filter((code): code is string => Boolean(code?.trim()))),
  ].sort();
  return unique.length > 0 ? unique.join(', ') : null;
}

function resolveFinalScope(request: QueueFinalRow): string | null {
  const roundSteps = request.steps.filter(
    (candidate) => candidate.submissionRound === request.submissionRound,
  );
  const programCodes = [
    request.program?.programCode,
    ...roundSteps.map((candidate) => candidate.forProgram?.programCode),
  ];
  const directPrograms = joinUniqueCodes(programCodes);
  if (directPrograms) return directPrograms;

  const coursePrograms = joinUniqueCodes(
    request.course?.curriculumItems.map(
      (item) => item.version.program.programCode,
    ) ?? [],
  );
  if (coursePrograms) return coursePrograms;

  return (
    joinUniqueCodes([request.subjectGroup?.groupCode]) ??
    joinUniqueCodes([request.course?.courseCode]) ??
    joinUniqueCodes([request.course?.ownerGroup?.groupCode]) ??
    joinUniqueCodes(
      roundSteps.map((candidate) => candidate.forSubjectGroup?.groupCode),
    ) ??
    joinUniqueCodes(
      roundSteps.map((candidate) => candidate.forFaculty?.unitCode),
    ) ??
    joinUniqueCodes([request.targetCode])
  );
}

function toFinalQueueItem(
  request: QueueFinalRow,
  today: Date,
): ApprovalQueueItemDto {
  const officeSteps = request.steps.filter(
    (candidate) => candidate.approvalLevel === APPROVAL_LEVEL.ACADEMIC_OFFICE,
  );
  const step =
    officeSteps.find(
      (candidate) => candidate.submissionRound === request.submissionRound,
    ) ?? officeSteps[0];
  const submittedAt = step?.createdAt ?? request.levelEnteredAt ?? today;
  return {
    ...base(request, today),
    approvalLevel: APPROVAL_LEVEL.ACADEMIC_OFFICE,
    standsFor: resolveFinalScope(request),
    submittedAt: submittedAt.toISOString(),
    delegatedFor: [],
  };
}
