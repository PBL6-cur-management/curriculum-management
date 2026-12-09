import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { COURSE_RELATION_ROOT_KEY } from './useCourseRelations';
import { COURSE_QUERY_ROOT } from '../../../shared/courses/courseQueryKeys';
import { subjectGroupsQueryKey } from '../../../shared/subject-groups/subjectGroups';
import {
  addCourseLecturer,
  changeCourseStatus,
  createCourse,
  fetchCourse,
  fetchCourseHistory,
  fetchCourseLecturerCandidates,
  fetchCourses,
  removeCourseLecturer,
  updateCourse,
  updateCourseLecturer,
  type CourseAction,
  type CourseDetail,
  type CourseQuery,
  type DiscontinueCourseRequest,
  type UpdateCourseRequest,
} from '../api/courses';

export const COURSE_QUERY_KEYS = {
  all: COURSE_QUERY_ROOT,
  list: (query: CourseQuery) => [...COURSE_QUERY_ROOT, 'list', query] as const,
  detail: (courseId: string) =>
    [...COURSE_QUERY_ROOT, 'detail', courseId] as const,
  lecturerCandidates: (courseId: string, search: string) =>
    [...COURSE_QUERY_ROOT, 'lecturer-candidates', courseId, search] as const,
  history: (courseId: string) =>
    [...COURSE_QUERY_ROOT, 'history', courseId] as const,
};

export function useCourseList(query: CourseQuery) {
  return useQuery({
    queryKey: COURSE_QUERY_KEYS.list(query),
    queryFn: () => fetchCourses(query),
    placeholderData: keepPreviousData,
  });
}

export function useCourse(courseId: string, enabled = true) {
  return useQuery({
    queryKey: COURSE_QUERY_KEYS.detail(courseId),
    queryFn: () => fetchCourse(courseId),
    enabled: enabled && Boolean(courseId),
  });
}

export function useCourseHistory(courseId: string, enabled = true) {
  return useQuery({
    queryKey: COURSE_QUERY_KEYS.history(courseId),
    queryFn: () => fetchCourseHistory(courseId),
    enabled: enabled && Boolean(courseId),
  });
}

export function useCourseLecturerCandidates(courseId: string, search: string, enabled: boolean) {
  return useQuery({
    queryKey: COURSE_QUERY_KEYS.lecturerCandidates(courseId, search.trim()),
    queryFn: () => fetchCourseLecturerCandidates(courseId, search),
    enabled,
  });
}

export function useAddCourseLecturer(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { lecturerId: string; isPrimary?: boolean }) =>
      addCourseLecturer(courseId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: COURSE_QUERY_KEYS.detail(courseId) });
      void qc.invalidateQueries({ queryKey: [...COURSE_QUERY_KEYS.all, 'list'] });
    },
  });
}

export function useUpdateCourseLecturer(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      lecturerId,
      isPrimary,
    }: {
      lecturerId: string;
      isPrimary: boolean;
    }) => updateCourseLecturer(courseId, lecturerId, { isPrimary }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: COURSE_QUERY_KEYS.detail(courseId) });
      void qc.invalidateQueries({ queryKey: [...COURSE_QUERY_KEYS.all, 'list'] });
    },
  });
}

export function useRemoveCourseLecturer(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (lecturerId: string) => removeCourseLecturer(courseId, lecturerId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: COURSE_QUERY_KEYS.detail(courseId) });
      void qc.invalidateQueries({ queryKey: [...COURSE_QUERY_KEYS.all, 'list'] });
    },
  });
}

// Every course mutation returns the full detail, so it replaces the cached detail without a refetch.
// Subject-group impact lists courses too, hence the second invalidation.
function useCourseMutation<TVars>(
  mutationFn: (vars: TVars) => Promise<CourseDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (course) => {
      queryClient.setQueryData(COURSE_QUERY_KEYS.detail(course.id), course);
      void queryClient.invalidateQueries({
        queryKey: [...COURSE_QUERY_KEYS.all, 'list'],
      });
      void queryClient.invalidateQueries({ queryKey: subjectGroupsQueryKey });
      // A discontinue can write a REPLACEMENT relation; every course's relation list may have changed.
      void queryClient.invalidateQueries({
        queryKey: COURSE_RELATION_ROOT_KEY,
      });
    },
  });
}

export const useCreateCourse = () => useCourseMutation(createCourse);
export const useUpdateCourse = () =>
  useCourseMutation(
    ({ courseId, body }: { courseId: string; body: UpdateCourseRequest }) =>
      updateCourse(courseId, body),
  );
export const useChangeCourseStatus = () =>
  useCourseMutation(
    ({
      courseId,
      action,
      body,
    }: {
      courseId: string;
      action: CourseAction;
      body?: DiscontinueCourseRequest;
    }) => changeCourseStatus(courseId, action, body),
  );
