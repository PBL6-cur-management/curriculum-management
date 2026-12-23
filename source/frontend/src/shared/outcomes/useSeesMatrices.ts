import { useMe } from '../auth/useMe';
import { hasPermission } from '../auth/permissions';

// The matrices and the coverage report are staff screens gated by outcome.view.
export function useSeesMatrices(): boolean {
  const { data: me } = useMe();
  return hasPermission(me, 'outcome.view');
}
