import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { meQueryKey } from '../../../shared/auth/me';
import {
  getRoleGeneration,
  isSameRoleGeneration,
} from '../../../shared/auth/roleSession';
import {
  clearMatrixCell,
  createRole,
  deleteRole,
  fetchPermissionMatrix,
  setMatrixCell,
  updateRole,
} from '../api/permissionMatrix';
import type {
  CreateRoleRequest,
  MatrixCell,
  PermissionMatrix,
  SetRolePermissionRequest,
  UpdateRoleRequest,
} from '../api/permissionMatrix';

export const PERMISSION_MATRIX_QUERY_KEY = ['permission-matrix'] as const;
export const ROLES_QUERY_KEY = ['roles'] as const;

export function usePermissionMatrix() {
  return useQuery({
    queryKey: PERMISSION_MATRIX_QUERY_KEY,
    queryFn: fetchPermissionMatrix,
  });
}

export function useCreateRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateRoleRequest) => createRole(body),
    retry: false,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: PERMISSION_MATRIX_QUERY_KEY }),
        client.invalidateQueries({ queryKey: ROLES_QUERY_KEY }),
      ]),
  });
}

export function useUpdateRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      roleCode,
      body,
    }: {
      roleCode: string;
      body: UpdateRoleRequest;
    }) => updateRole(roleCode, body),
    retry: false,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: PERMISSION_MATRIX_QUERY_KEY }),
        client.invalidateQueries({ queryKey: ROLES_QUERY_KEY }),
        client.invalidateQueries({ queryKey: meQueryKey }),
      ]),
  });
}

export function useDeleteRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (roleCode: string) => deleteRole(roleCode),
    retry: false,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: PERMISSION_MATRIX_QUERY_KEY }),
        client.invalidateQueries({ queryKey: ROLES_QUERY_KEY }),
        client.invalidateQueries({ queryKey: meQueryKey }),
      ]),
  });
}

export function useMatrixMutations() {
  const client = useQueryClient();
  function update(
    roleCode: string,
    permissionCode: string,
    cell: MatrixCell | undefined,
  ) {
    client.setQueryData<PermissionMatrix>(
      PERMISSION_MATRIX_QUERY_KEY,
      (current) =>
        current && {
          ...current,
          cells: [
            ...current.cells.filter(
              (entry) =>
                !(
                  entry.roleCode === roleCode &&
                  entry.permissionCode === permissionCode
                ),
            ),
            ...(cell ? [cell] : []),
          ],
        },
    );
  }
  function refresh() {
    return Promise.all([
      client.invalidateQueries({ queryKey: PERMISSION_MATRIX_QUERY_KEY }),
      client.invalidateQueries({ queryKey: meQueryKey }),
    ]);
  }
  const set = useMutation({
    mutationFn: ({
      roleCode,
      permissionCode,
      body,
    }: {
      roleCode: string;
      permissionCode: string;
      body: SetRolePermissionRequest;
    }) => setMatrixCell(roleCode, permissionCode, body),
    onMutate: () => getRoleGeneration(),
    onSuccess: (cell, _variables, startedGeneration) => {
      if (!isSameRoleGeneration(startedGeneration)) return;
      update(cell.roleCode, cell.permissionCode, cell);
    },
  });
  const clear = useMutation({
    mutationFn: ({
      roleCode,
      permissionCode,
    }: {
      roleCode: string;
      permissionCode: string;
    }) => clearMatrixCell(roleCode, permissionCode),
    onMutate: () => getRoleGeneration(),
    onSuccess: (_data, variables, startedGeneration) => {
      if (!isSameRoleGeneration(startedGeneration)) return;
      update(variables.roleCode, variables.permissionCode, undefined);
    },
  });
  return { set, clear, refresh };
}
