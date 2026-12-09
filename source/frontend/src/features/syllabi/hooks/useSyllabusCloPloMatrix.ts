import { useQuery } from '@tanstack/react-query';
import {
  fetchCoursePloMatrix,
  fetchItemCloPlo,
} from '../../outcomes/api/outcomes';
import { OUTCOME_QUERY_KEYS } from '../../outcomes/hooks/useOutcomes';

export function useSyllabusCloPloMatrix(itemId?: string, versionId?: string) {
  const enabled = Boolean(itemId && versionId);
  const item = useQuery({
    queryKey: OUTCOME_QUERY_KEYS.itemCloPlo(itemId ?? ''),
    queryFn: () => fetchItemCloPlo(itemId!),
    enabled,
    retry: false,
  });
  const course = useQuery({
    queryKey: OUTCOME_QUERY_KEYS.coursePlo(versionId ?? ''),
    queryFn: () => fetchCoursePloMatrix(versionId!),
    enabled,
    retry: false,
  });
  return { item, course, enabled };
}
