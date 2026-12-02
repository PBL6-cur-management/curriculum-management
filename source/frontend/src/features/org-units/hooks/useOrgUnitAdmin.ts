import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { orgUnitsQueryKey } from '../../../shared/org-units/orgUnits';
import {
  activateOrgUnit,
  addOrgUnitMember,
  appointOrgUnitLeader,
  createOrgUnit,
  deactivateOrgUnit,
  fetchOrgUnitPersonnel,
  removeOrgUnitLeader,
  removeOrgUnitMember,
  updateOrgUnit,
  updateOrgUnitLeader,
  updateOrgUnitMember,
  type AddOrgUnitMemberInput,
  type AppointOrgUnitLeaderInput,
  type UpdateOrgUnitLeaderInput,
  type UpdateOrgUnitMemberInput,
} from '../api/orgUnitAdmin';

export const orgUnitPersonnelKey = (unitId: string) =>
  ['org-units', 'personnel', unitId] as const;

function useInvalidateOrgUnits() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: orgUnitsQueryKey });
}

function useInvalidatePersonnel(unitId: string) {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: orgUnitPersonnelKey(unitId) });
    void client.invalidateQueries({ queryKey: ['users'] });
  };
}

export function useOrgUnitPersonnel(unitId: string) {
  return useQuery({
    queryKey: orgUnitPersonnelKey(unitId),
    queryFn: () => fetchOrgUnitPersonnel(unitId),
    enabled: Boolean(unitId),
  });
}

export function useAddOrgUnitMember(unitId: string) {
  const invalidate = useInvalidatePersonnel(unitId);
  return useMutation({
    mutationFn: (body: AddOrgUnitMemberInput) => addOrgUnitMember(unitId, body),
    onSuccess: invalidate,
  });
}

export function useUpdateOrgUnitMember(unitId: string) {
  const invalidate = useInvalidatePersonnel(unitId);
  return useMutation({
    mutationFn: ({
      userId,
      body,
    }: {
      userId: string;
      body: UpdateOrgUnitMemberInput;
    }) => updateOrgUnitMember(unitId, userId, body),
    onSuccess: invalidate,
  });
}

export function useRemoveOrgUnitMember(unitId: string) {
  const invalidate = useInvalidatePersonnel(unitId);
  return useMutation({
    mutationFn: (userId: string) => removeOrgUnitMember(unitId, userId),
    onSuccess: invalidate,
  });
}

export function useAppointOrgUnitLeader(unitId: string) {
  const invalidate = useInvalidatePersonnel(unitId);
  return useMutation({
    mutationFn: (body: AppointOrgUnitLeaderInput) =>
      appointOrgUnitLeader(unitId, body),
    onSuccess: invalidate,
  });
}

export function useUpdateOrgUnitLeader(unitId: string) {
  const invalidate = useInvalidatePersonnel(unitId);
  return useMutation({
    mutationFn: ({
      assignmentId,
      body,
    }: {
      assignmentId: string;
      body: UpdateOrgUnitLeaderInput;
    }) => updateOrgUnitLeader(unitId, assignmentId, body),
    onSuccess: invalidate,
  });
}

export function useRemoveOrgUnitLeader(unitId: string) {
  const invalidate = useInvalidatePersonnel(unitId);
  return useMutation({
    mutationFn: (assignmentId: string) =>
      removeOrgUnitLeader(unitId, assignmentId),
    onSuccess: invalidate,
  });
}
export function useCreateOrgUnit() {
  const invalidate = useInvalidateOrgUnits();
  return useMutation({ mutationFn: createOrgUnit, onSuccess: invalidate });
}
export function useUpdateOrgUnit() {
  const invalidate = useInvalidateOrgUnits();
  return useMutation({
    mutationFn: ({
      unitId,
      body,
    }: {
      unitId: string;
      body: Parameters<typeof updateOrgUnit>[1];
    }) => updateOrgUnit(unitId, body),
    onSuccess: invalidate,
  });
}
export function useDeactivateOrgUnit() {
  const invalidate = useInvalidateOrgUnits();
  return useMutation({ mutationFn: deactivateOrgUnit, onSuccess: invalidate });
}
export function useActivateOrgUnit() {
  const invalidate = useInvalidateOrgUnits();
  return useMutation({ mutationFn: activateOrgUnit, onSuccess: invalidate });
}
