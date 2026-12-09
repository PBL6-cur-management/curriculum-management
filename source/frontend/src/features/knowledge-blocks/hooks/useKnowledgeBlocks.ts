import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

export function useUpdateKnowledgeBlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: UpdateKnowledgeBlockInput;
    }) => updateKnowledgeBlock(id, body),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: KNOWLEDGE_BLOCKS_QUERY_KEY }),
  });
}

export function useDeleteKnowledgeBlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteKnowledgeBlock(id),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: KNOWLEDGE_BLOCKS_QUERY_KEY }),
  });
}

export function useSetBlockDirectorApproval() {
  const qc = useQueryClient();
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
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: KNOWLEDGE_BLOCKS_QUERY_KEY }),
  });
}

export function useSetCourseDirectorOverride() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      courseId,
      override,
    }: {
      courseId: string;
      override: boolean | null;
    }) => setCourseDirectorOverride(courseId, override),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: KNOWLEDGE_BLOCKS_QUERY_KEY }),
  });
}
