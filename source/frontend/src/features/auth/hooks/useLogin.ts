import { useMutation, useQueryClient } from '@tanstack/react-query';
import { meQueryKey } from '../../../shared/auth/me';
import { bumpRoleGeneration } from '../../../shared/auth/roleSession';
import { clearNavigationMemory } from '../../../shared/layout/navigationMemory';
import { login } from '../api/auth';

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: login,
    onSuccess: async (me) => {
      // A session timeout only clears /me. A new login must not reuse the old account's data.
      bumpRoleGeneration();
      await queryClient.cancelQueries();
      const session = queryClient
        .getQueryCache()
        .find({ queryKey: meQueryKey });
      queryClient.removeQueries({ predicate: (query) => query !== session });
      clearNavigationMemory();
      queryClient.setQueryData(meQueryKey, me);
    },
  });
}
