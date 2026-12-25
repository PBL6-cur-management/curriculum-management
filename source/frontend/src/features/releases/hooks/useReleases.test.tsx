import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RELEASE_OPTIONS_QUERY_ROOT } from '../../../shared/releases/semesters';
import { cohortSchedule, json } from '../testRender';
import {
  RELEASE_QUERY_KEYS,
  useAssignCohortVersions,
  useUpdateCohort,
  useUpdateCohortVersionStatus,
} from './useReleases';

afterEach(() => vi.unstubAllGlobals());

function createWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
}

describe('useReleases cache invalidation (P1-6)', () => {
  it('invalidates majors after cohort version assignment and status updates', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(cohortSchedule())),
    );

    const { result: assign } = renderHook(() => useAssignCohortVersions('p1'), {
      wrapper: createWrapper(client),
    });
    await act(async () => {
      await assign.current.mutateAsync({
        programVersionId: 'v1',
        cohortIds: ['k1'],
        fromSemesterId: 's1',
        expectedRevision: 'rev-1',
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['majors'] }),
    );

    invalidateSpy.mockClear();
    const { result: status } = renderHook(
      () => useUpdateCohortVersionStatus('p1'),
      { wrapper: createWrapper(client) },
    );
    await act(async () => {
      await status.current.mutateAsync({
        assignmentId: 'a1',
        body: { status: 'DISABLED', expectedRevision: 'rev-1' },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['majors'] }),
    );
  });

  it('invalidates release details, programs, majors and release-options after updating a cohort', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    client.setQueryData(RELEASE_QUERY_KEYS.cohortDetail('k1'), {
      cohort: { id: 'k1', cohortCode: 'K2025', intakeYear: 2025 },
    });
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json({ id: 'k1', cohortCode: 'K2025-NEW', intakeYear: 2025 }),
      ),
    );

    const { result } = renderHook(() => useUpdateCohort(), {
      wrapper: createWrapper(client),
    });
    await act(async () => {
      await result.current.mutateAsync({
        id: 'k1',
        body: { cohortCode: 'K2025-NEW' },
      });
    });

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: RELEASE_OPTIONS_QUERY_ROOT }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ['releases'] }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ['programs'] }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ['majors'] }),
      );
    });
  });
});
