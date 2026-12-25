import { useMutation, useQueryClient } from '@tanstack/react-query';
import { meQueryKey, selectActiveRole, type Me } from './me';
import { bumpRoleGeneration } from './roleSession';
import { clearNavigationMemory } from '../layout/navigationMemory';

export function useSelectActiveRole() {
  const queryClient = useQueryClient();
  return useMutation<Me, Error, string>({
    mutationFn: selectActiveRole,
    onSuccess: async (nextMe) => {
      // Advance the role generation before cancelling/clearing so any in-flight
      // mutation from the previous role skips writing to the cache when it settles.
      bumpRoleGeneration();
      await queryClient.cancelQueries();
      const session = queryClient
        .getQueryCache()
        .find({ queryKey: meQueryKey });
      queryClient.removeQueries({ predicate: (query) => query !== session });
      clearNavigationMemory();
      queryClient.setQueryData(meQueryKey, nextMe);
    },
  });
}
