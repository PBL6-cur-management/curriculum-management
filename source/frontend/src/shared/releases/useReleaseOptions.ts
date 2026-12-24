import { useQuery } from '@tanstack/react-query';
import { fetchCohorts, fetchSemesters, releaseOptionKeys } from './semesters';

export const useSemesters = (enabled = true) =>
  useQuery({
    queryKey: releaseOptionKeys.semesters,
    enabled,
    queryFn: fetchSemesters,
  });

export const useCohorts = () =>
  useQuery({ queryKey: releaseOptionKeys.cohorts, queryFn: fetchCohorts });
