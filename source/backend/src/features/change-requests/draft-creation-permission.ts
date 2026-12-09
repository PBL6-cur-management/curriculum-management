import {
  ChangeRequestType,
  type ChangeTargetType,
} from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import {
  WORKSPACE_KIND,
  workspaceKindFor,
} from '../../shared/change-requests/request-kinds.js';
import { COMMON_ERRORS } from '../../shared/exception/error-codes.js';
import { CHANGE_REQUEST_ERRORS } from './change-request-feature.errors.js';

export function creationPermission(type: ChangeRequestType) {
  return type === ChangeRequestType.ORGANIZATION
    ? PERMISSIONS.CHANGE_REQUEST_CREATE_ORGANIZATIONAL
    : PERMISSIONS.CHANGE_REQUEST_CREATE;
}

export function draftCreationError(
  access: AccessContext,
  type: ChangeRequestType,
  targetType: ChangeTargetType,
  programId: string | null,
) {
  if (!access.has(creationPermission(type)))
    return COMMON_ERRORS.PERMISSION_DENIED;
  if (workspaceKindFor(type, targetType) !== WORKSPACE_KIND.PROGRAM_VERSION)
    return null;
  const active = access.assignments.filter(
    (a) =>
      access.activeRoleCode === null || access.activeRoleCode === a.roleCode,
  );
  if (active.some((a) => a.roleCode === 'R1')) return null;
  const directors = active.filter((a) => a.roleCode === 'R3');
  if (!directors.length)
    return CHANGE_REQUEST_ERRORS.PROGRAM_CREATOR_RESTRICTED;
  return programId &&
    directors.some((a) => a.scope.all || a.scope.programIds.has(programId))
    ? null
    : COMMON_ERRORS.OUT_OF_SCOPE;
}
