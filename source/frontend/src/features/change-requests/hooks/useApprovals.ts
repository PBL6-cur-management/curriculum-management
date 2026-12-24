import type { RescheduleInput } from '../../../shared/releases/semesters';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { COURSE_QUERY_ROOT } from '../../../shared/courses/courseQueryKeys';
import { CURRICULUM_QUERY_ROOT } from '../../../shared/curriculum/curriculumQueryRoot';
import { OUTCOME_QUERY_ROOT } from '../../../shared/outcomes/outcomeQueryRoot';
import { PUBLICATION_QUERY_ROOT } from '../../../shared/publication/publicationQueryRoot';
import {
  approveChangeRequest,
  createComment,
  fetchFinalApproval,
  finalApproveChangeRequest,
  rescheduleChangeRequest,
  type FinalApproveInput,
  getApprovalHistory,
  getApprovalQueue,
  listComments,
  overrideChangeRequest,
  rejectChangeRequest,
  returnChangeRequest,
  uploadDocument,
  type ApprovalQueueQuery,
  type OverrideDecisionBody,
} from '../api/changeRequests';
import {
  CHANGE_REQUEST_QUERY_KEYS,
  useRequestMutation,
} from './useChangeRequests';

// A decision replaces the cached detail and refetches the rest of the root, the queue included (US-061 AC4).
export const useApproveChangeRequest = (id: string) =>
  useRequestMutation((remark?: string) => approveChangeRequest(id, remark));
export const useReturnChangeRequest = (id: string) =>
  useRequestMutation((remark: string) => returnChangeRequest(id, remark));
export const useRejectChangeRequest = (id: string) =>
  useRequestMutation((remark: string) => rejectChangeRequest(id, remark));
export const useOverrideChangeRequest = (id: string) =>
  useRequestMutation((body: OverrideDecisionBody) =>
    overrideChangeRequest(id, body),
  );

// The preview is what the office decides on: recomputed on every visit, never cached across them.
export function useFinalApprovalPreview(id: string) {
  return useQuery({
    queryKey: CHANGE_REQUEST_QUERY_KEYS.finalApproval(id),
    queryFn: () => fetchFinalApproval(id),
    enabled: Boolean(id),
    staleTime: 0,
  });
}

// The signed file is saved before the decision, even when approval subsequently
// fails. Refresh the detail without reloading the preview mid-confirmation.
export function useAttachApprovalDecision(id: string) {
  const queryClient = useQueryClient();
  return async (file: File) => {
    const document = await uploadDocument(id, 'APPROVAL_DECISION', file);
    void queryClient.invalidateQueries({
      queryKey: CHANGE_REQUEST_QUERY_KEYS.detail(id),
    });
    return document;
  };
}

// Approving releases versions and may publish a revision: everything that shows them is read again.
const RELEASE_ROOTS = [
  ['programs'],
  ['releases'],
  ['syllabi'],
  ['consistency'],
  CURRICULUM_QUERY_ROOT,
  OUTCOME_QUERY_ROOT,
  COURSE_QUERY_ROOT,
  PUBLICATION_QUERY_ROOT,
];

export function useRescheduleChangeRequest(id: string) {
  return useRequestMutation(
    (body: RescheduleInput) => rescheduleChangeRequest(id, body),
    RELEASE_ROOTS,
  );
}

export function useFinalApprove(id: string) {
  return useRequestMutation(
    (body: FinalApproveInput) => finalApproveChangeRequest(id, body),
    RELEASE_ROOTS,
  );
}

// Loaded when the history is opened: the current round is already on the page.
export function useApprovalHistory(id: string, enabled: boolean) {
  return useQuery({
    queryKey: CHANGE_REQUEST_QUERY_KEYS.history(id),
    queryFn: () => getApprovalHistory(id),
    enabled,
  });
}

export function useComments(id: string) {
  return useQuery({
    queryKey: CHANGE_REQUEST_QUERY_KEYS.comments(id),
    queryFn: () => listComments(id),
  });
}

export function useCreateComment(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (content: string) => createComment(id, content),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: CHANGE_REQUEST_QUERY_KEYS.comments(id),
      }),
  });
}

export function useApprovalQueue(query: ApprovalQueueQuery) {
  return useQuery({
    queryKey: CHANGE_REQUEST_QUERY_KEYS.queue(query),
    queryFn: () => getApprovalQueue(query),
    // Changing the request-type filter keeps the previous rows instead of blanking the table.
    placeholderData: keepPreviousData,
  });
}
