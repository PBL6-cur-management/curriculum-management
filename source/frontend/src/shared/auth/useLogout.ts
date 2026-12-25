import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { ROUTES } from '../../routes';
import { logout } from './me';
import { bumpRoleGeneration } from './roleSession';
import { clearNavigationMemory } from '../layout/navigationMemory';

export function useLogout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: logout,
    onSettled: () => {
      bumpRoleGeneration();
      clearNavigationMemory();
      queryClient.clear();
      void navigate(ROUTES.login, { replace: true });
    },
  });
}
