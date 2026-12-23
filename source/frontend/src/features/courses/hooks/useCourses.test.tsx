import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { KNOWLEDGE_BLOCKS_QUERY_KEY } from '../../knowledge-blocks/hooks/useKnowledgeBlocks';
import { SYLLABUS_QUERY_KEYS } from '../../syllabi/hooks/useSyllabus';
import {
  COURSE_QUERY_KEYS,
  useAddCourseLecturer,
  useRemoveCourseLecturer,
  useUpdateCourse,
  useUpdateCourseLecturer,
} from './useCourses';

afterEach(() => vi.unstubAllGlobals());

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000 } },
  });
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  }
  return { client, wrapper };
}

it.each(['POST', 'PATCH', 'DELETE'])(
  'refreshes candidates, assignments and syllabus names after %s',
  async (method) => {
    const { client, wrapper } = setup();
    const detail = COURSE_QUERY_KEYS.detail('c1');
    const candidates = COURSE_QUERY_KEYS.lecturerCandidates('c1', 'Anh');
    const list = COURSE_QUERY_KEYS.list({ isCore: false });
    const syllabus = SYLLABUS_QUERY_KEYS.course('c1');
    const otherSyllabus = SYLLABUS_QUERY_KEYS.course('c2');
    client.setQueryData(detail, { id: 'c1', lecturers: [] });
    for (const key of [candidates, list, syllabus, otherSyllabus])
      client.setQueryData(key, []);
    const lecturers =
      method === 'DELETE'
        ? []
        : [{ lecturerId: 'u1', isPrimary: method === 'PATCH' }];
    const fetchMock = vi.fn(async () => Response.json(lecturers));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(
      () => ({
        add: useAddCourseLecturer('c1'),
        update: useUpdateCourseLecturer('c1'),
        remove: useRemoveCourseLecturer('c1'),
      }),
      { wrapper },
    );
    await act(async () => {
      if (method === 'POST')
        await result.current.add.mutateAsync({
          lecturerId: 'u1',
          isPrimary: false,
        });
      if (method === 'PATCH')
        await result.current.update.mutateAsync({
          lecturerId: 'u1',
          isPrimary: true,
        });
      if (method === 'DELETE') await result.current.remove.mutateAsync('u1');
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/courses/c1/lecturers' + (method === 'POST' ? '' : '/u1'),
      expect.objectContaining({ method }),
    );
    expect(client.getQueryData(detail)).toEqual({ id: 'c1', lecturers });
    for (const key of [candidates, list, syllabus]) {
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    }
    expect(client.getQueryState(otherSyllabus)?.isInvalidated).toBe(false);
  },
);

it('refreshes counts, approval routing and syllabus after moving a course to another block', async () => {
  const { client, wrapper } = setup();
  const keys = [
    [...KNOWLEDGE_BLOCKS_QUERY_KEY, 'list'],
    [...KNOWLEDGE_BLOCKS_QUERY_KEY, 'director-routing', { blockId: 'old' }],
    SYLLABUS_QUERY_KEYS.course('c1'),
    [...COURSE_QUERY_KEYS.all, 'search', 'IT'],
  ];
  for (const key of keys) client.setQueryData(key, []);
  vi.stubGlobal('fetch', async () =>
    Response.json({ id: 'c1', knowledgeBlock: { id: 'new' } }),
  );
  const { result } = renderHook(useUpdateCourse, { wrapper });
  await act(async () => {
    await result.current.mutateAsync({
      courseId: 'c1',
      body: { knowledgeBlockId: 'new', isCore: false },
    });
  });
  for (const key of keys)
    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
});
