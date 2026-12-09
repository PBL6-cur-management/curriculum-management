import { useMutation, useQueryClient } from '@tanstack/react-query';
import { meQueryKey, selectActiveRole, type Me } from './me';

export function useSelectActiveRole() {
  const queryClient = useQueryClient();
  return useMutation<Me, Error, string>({
    mutationFn: selectActiveRole,
    onSuccess: (nextMe) => {
      queryClient.setQueryData(meQueryKey, nextMe);
      void queryClient.invalidateQueries({
        predicate: (query) =>
          !(query.queryKey[0] === 'auth' && query.queryKey[1] === 'me'),
      });
    },
  });
}
