import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { COURSE_QUERY_ROOT } from '../../../shared/courses/courseQueryKeys';
import { SYLLABUS_QUERY_KEYS } from '../../syllabi/hooks/useSyllabus';
import {
  createKnowledgeBlock,
  deleteKnowledgeBlock,
  listDirectorRoutingCourses,
  listKnowledgeBlocks,
  setBlockDirectorApproval,
  setCourseDirectorOverride,
  updateKnowledgeBlock,
  type CreateKnowledgeBlockInput,
  type UpdateKnowledgeBlockInput,
} from '../api/knowledgeBlocks';

export const KNOWLEDGE_BLOCKS_QUERY_KEY = ['knowledge-blocks'] as const;

export function useKnowledgeBlocks(enabled = true) {
  return useQuery({
    queryKey: [...KNOWLEDGE_BLOCKS_QUERY_KEY, 'list'],
    queryFn: listKnowledgeBlocks,
    enabled,
  });
}

export function useDirectorRoutingCourses(
  params: { blockId?: string; q?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: [...KNOWLEDGE_BLOCKS_QUERY_KEY, 'director-routing', params],
    queryFn: () => listDirectorRoutingCourses(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useCreateKnowledgeBlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateKnowledgeBlockInput) => createKnowledgeBlock(body),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: KNOWLEDGE_BLOCKS_QUERY_KEY }),
  });
}

function useRefreshBlockData() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: KNOWLEDGE_BLOCKS_QUERY_KEY }),
      qc.invalidateQueries({ queryKey: COURSE_QUERY_ROOT }),
      qc.invalidateQueries({ queryKey: SYLLABUS_QUERY_KEYS.all }),
    ]);
}

export function useUpdateKnowledgeBlock() {
  const refresh = useRefreshBlockData();
  return useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: UpdateKnowledgeBlockInput;
    }) => updateKnowledgeBlock(id, body),
    onSuccess: refresh,
  });
}

export function useDeleteKnowledgeBlock() {
  const refresh = useRefreshBlockData();
  return useMutation({
    mutationFn: (id: string) => deleteKnowledgeBlock(id),
    onSuccess: refresh,
  });
}

export function useSetBlockDirectorApproval() {
  const refresh = useRefreshBlockData();
  return useMutation({
    mutationFn: ({
      id,
      requiresDirectorApproval,
      resetCourseOverrides,
    }: {
      id: string;
      requiresDirectorApproval: boolean;
      resetCourseOverrides?: boolean;
    }) =>
      setBlockDirectorApproval(
        id,
        requiresDirectorApproval,
        resetCourseOverrides,
      ),
    onSuccess: refresh,
  });
}

export function useSetCourseDirectorOverride() {
  const refresh = useRefreshBlockData();
  return useMutation({
    mutationFn: ({
      courseId,
      override,
    }: {
      courseId: string;
      override: boolean | null;
    }) => setCourseDirectorOverride(courseId, override),
    onSuccess: refresh,
  });
}
