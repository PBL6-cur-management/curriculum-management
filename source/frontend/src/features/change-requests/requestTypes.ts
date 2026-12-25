import type { PermissionCode } from '../../shared/auth/permissions';
import { hasPermission, PERMISSIONS } from '../../shared/auth/permissions';
import type { Me } from '../../shared/auth/me';
import type { ChangeRequestType, ChangeTargetType } from './api/changeRequests';

// Mirrors the backend TYPE_TARGETS: which kinds of target a type takes.
export const TYPE_TARGETS: Record<
  ChangeRequestType,
  readonly ChangeTargetType[]
> = {
  GRADING_FORMULA: ['COURSE'],
  OUTCOME: ['COURSE', 'PROGRAM'],
  SYLLABUS_CONTENT: ['COURSE'],
  CURRICULUM: ['PROGRAM'],
  COURSE_RELATION: ['COURSE'],
  PROGRAM_INFO: ['PROGRAM'],
  ORGANIZATION: ['SUBJECT_GROUP', 'PROGRAM'],
};

// Ordered top-to-bottom following the official ĐCCT structure (Mục 1–8 -> Mô tả/Mục tiêu -> CĐR -> Đánh giá -> Khung/TT CTĐT).
export const DATA_TYPES = [
  'COURSE_RELATION',
  'SYLLABUS_CONTENT',
  'OUTCOME',
  'GRADING_FORMULA',
  'CURRICULUM',
  'PROGRAM_INFO',
] as const satisfies readonly ChangeRequestType[];

export const ORGANIZATION_TYPES = [
  'ORGANIZATION',
] as const satisfies readonly ChangeRequestType[];

// Every type the backend creates is offered; kept as an empty list for the form's disabled-option check.
export const UNSUPPORTED_TYPES: readonly ChangeRequestType[] = [];

// Mirrors the backend editPermissionsFor: a type is offered to someone who holds one of these somewhere.
export const EDIT_PERMISSIONS: Record<
  ChangeRequestType,
  readonly PermissionCode[]
> = {
  GRADING_FORMULA: [PERMISSIONS.gradingFormulaEdit],
  OUTCOME: [PERMISSIONS.ploEdit, PERMISSIONS.cloEdit],
  SYLLABUS_CONTENT: [PERMISSIONS.syllabusEdit],
  CURRICULUM: [PERMISSIONS.curriculumEdit],
  COURSE_RELATION: [PERMISSIONS.courseEdit, PERMISSIONS.courseRelationEdit],
  PROGRAM_INFO: [PERMISSIONS.programEditInfo],
  ORGANIZATION: [PERMISSIONS.changeRequestCreateOrganizational],
};

export function canCreateProgramRequest(me: Me | null | undefined): boolean {
  return (
    me?.roles.some(
      (role) => role.roleCode === 'R1' || role.roleCode === 'R3',
    ) ?? false
  );
}

export function canCreateProgramOrgRequest(
  me: Me | null | undefined,
): boolean {
  return (
    me?.roles.some(
      (role) =>
        role.roleCode === 'R1' ||
        role.roleCode === 'R2' ||
        role.roleCode === 'R3',
    ) ?? false
  );
}

export function isRequestTypeAllowed(
  me: Me | null | undefined,
  type: ChangeRequestType,
): boolean {
  if (UNSUPPORTED_TYPES.includes(type)) return false;
  if (type === 'OUTCOME') {
    return TYPE_TARGETS.OUTCOME.some((kind) =>
      isTargetKindAllowed(me, 'OUTCOME', kind),
    );
  }
  if (
    (type === 'CURRICULUM' || type === 'PROGRAM_INFO') &&
    !canCreateProgramRequest(me)
  ) {
    return false;
  }
  return EDIT_PERMISSIONS[type].some((code) => hasPermission(me, code));
}

export function isTargetKindAllowed(
  me: Me | null | undefined,
  type: ChangeRequestType,
  targetType: ChangeTargetType,
): boolean {
  if (!TYPE_TARGETS[type].includes(targetType)) return false;
  if (type === 'OUTCOME') {
    if (targetType === 'COURSE') {
      return hasPermission(me, PERMISSIONS.cloEdit);
    }
    if (targetType === 'PROGRAM') {
      return (
        canCreateProgramRequest(me) && hasPermission(me, PERMISSIONS.ploEdit)
      );
    }
  }
  if (
    type === 'ORGANIZATION' &&
    targetType === 'PROGRAM' &&
    !canCreateProgramOrgRequest(me)
  ) {
    return false;
  }
  return true;
}
