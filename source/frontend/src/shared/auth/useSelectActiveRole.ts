import { useMutation, useQueryClient } from '@tanstack/react-query';
import { meQueryKey, selectActiveRole, type Me } from './me';
import { clearNavigationMemory } from '../layout/navigationMemory';

export function useSelectActiveRole() {
  const queryClient = useQueryClient();
  return useMutation<Me, Error, string>({
    mutationFn: selectActiveRole,
    onSuccess: async (nextMe) => {
      // Invalidating would refetch the previous screen under the new role
      // and keep its rows visible until a new list request completes.
      await queryClient.cancelQueries({ queryKey: meQueryKey, exact: true });
      const session = queryClient
        .getQueryCache()
        .find({ queryKey: meQueryKey });
      queryClient.removeQueries({ predicate: (query) => query !== session });
      clearNavigationMemory();
      queryClient.setQueryData(meQueryKey, nextMe);
    },
  });
}
