import { getJson, sendJson } from '../../../shared/api/client';
import type { components } from '../../../shared/api/schema';
import type { OrgUnit } from '../../../shared/org-units/orgUnits';

export type CreateOrgUnitRequest = components['schemas']['CreateOrgUnitDto'];
export type UpdateOrgUnitRequest = components['schemas']['UpdateOrgUnitDto'];

export interface OrgUnitLeader {
  assignmentId: string;
  userId: string;
  userCode: string;
  fullName: string;
  username: string;
  email: string | null;
  roleCode: string;
  validFrom: string;
  validTo: string | null;
}

export interface OrgUnitMember {
  id: string;
  userCode: string;
  fullName: string;
  username: string;
  email: string | null;
  status: 'ACTIVE' | 'DISABLED';
  isLeader: boolean;
  leaderAssignmentId: string | null;
}

export interface OrgUnitPersonnel {
  unitId: string;
  leaderRoleCode: string;
  leaders: OrgUnitLeader[];
  members: OrgUnitMember[];
}

export interface AddOrgUnitMemberInput {
  userId?: string;
  fullName?: string;
  email?: string;
}

export interface AddedOrgUnitMember {
  member: OrgUnitMember;
  temporaryPassword?: string | null;
}

export interface UpdateOrgUnitMemberInput {
  fullName?: string;
  email?: string | null;
  status?: 'ACTIVE' | 'DISABLED';
}

export interface AppointOrgUnitLeaderInput {
  userId: string;
  validFrom?: string;
  validTo?: string | null;
}

export interface UpdateOrgUnitLeaderInput {
  validFrom?: string;
  validTo?: string | null;
}

const ORG_UNITS_PATH = '/org-units';
const unitPath = (unitId: string) =>
  `${ORG_UNITS_PATH}/${encodeURIComponent(unitId)}`;
export const createOrgUnit = (body: CreateOrgUnitRequest) =>
  sendJson<OrgUnit>('POST', ORG_UNITS_PATH, body);
export const updateOrgUnit = (unitId: string, body: UpdateOrgUnitRequest) =>
  sendJson<OrgUnit>('PATCH', unitPath(unitId), body);
export const deactivateOrgUnit = (unitId: string) =>
  sendJson<OrgUnit>('POST', `${unitPath(unitId)}/deactivate`);
export const activateOrgUnit = (unitId: string) =>
  sendJson<OrgUnit>('POST', `${unitPath(unitId)}/activate`);

export const fetchOrgUnitPersonnel = (unitId: string) =>
  getJson<OrgUnitPersonnel>(`${unitPath(unitId)}/personnel`);
export const addOrgUnitMember = (unitId: string, body: AddOrgUnitMemberInput) =>
  sendJson<AddedOrgUnitMember>('POST', `${unitPath(unitId)}/members`, body);
export const updateOrgUnitMember = (
  unitId: string,
  userId: string,
  body: UpdateOrgUnitMemberInput,
) =>
  sendJson<OrgUnitMember>(
    'PATCH',
    `${unitPath(unitId)}/members/${encodeURIComponent(userId)}`,
    body,
  );
export const removeOrgUnitMember = (unitId: string, userId: string) =>
  sendJson<void>(
    'DELETE',
    `${unitPath(unitId)}/members/${encodeURIComponent(userId)}`,
  );
export const appointOrgUnitLeader = (
  unitId: string,
  body: AppointOrgUnitLeaderInput,
) => sendJson<OrgUnitLeader>('POST', `${unitPath(unitId)}/leaders`, body);
export const updateOrgUnitLeader = (
  unitId: string,
  assignmentId: string,
  body: UpdateOrgUnitLeaderInput,
) =>
  sendJson<OrgUnitLeader>(
    'PATCH',
    `${unitPath(unitId)}/leaders/${encodeURIComponent(assignmentId)}`,
    body,
  );
export const removeOrgUnitLeader = (unitId: string, assignmentId: string) =>
  sendJson<void>(
    'DELETE',
    `${unitPath(unitId)}/leaders/${encodeURIComponent(assignmentId)}`,
  );
