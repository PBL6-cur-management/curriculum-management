import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { COURSE_RELATION_ROOT_KEY } from './useCourseRelations';
import {
  getRoleGeneration,
  isSameRoleGeneration,
} from '../../../shared/auth/roleSession';
import { COURSE_QUERY_ROOT } from '../../../shared/courses/courseQueryKeys';
import { subjectGroupsQueryKey } from '../../../shared/subject-groups/subjectGroups';
import { KNOWLEDGE_BLOCKS_QUERY_KEY } from '../../knowledge-blocks/hooks/useKnowledgeBlocks';
import { SYLLABUS_QUERY_KEYS } from '../../syllabi/hooks/useSyllabus';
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
  type CourseLecturer,
  type CourseQuery,
  type DiscontinueCourseRequest,
  type UpdateCourseRequest,
} from '../api/courses';

export const COURSE_QUERY_KEYS = {
  all: COURSE_QUERY_ROOT,
  list: (query: CourseQuery) => [...COURSE_QUERY_ROOT, 'list', query] as const,
  detail: (courseId: string) =>
    [...COURSE_QUERY_ROOT, 'detail', courseId] as const,
  candidatesRoot: (courseId: string) =>
    [...COURSE_QUERY_ROOT, 'lecturer-candidates', courseId] as const,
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

export function useCourseLecturerCandidates(
  courseId: string,
  search: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: COURSE_QUERY_KEYS.lecturerCandidates(courseId, search.trim()),
    queryFn: () => fetchCourseLecturerCandidates(courseId, search),
    enabled,
  });
}

function useLecturerMutation<TVariables>(
  courseId: string,
  mutationFn: (variables: TVariables) => Promise<CourseLecturer[]>,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onMutate: () => getRoleGeneration(),
    onSuccess: (lecturers, _variables, startedGeneration) => {
      if (!isSameRoleGeneration(startedGeneration)) return;
      qc.setQueryData<CourseDetail>(
        COURSE_QUERY_KEYS.detail(courseId),
        (course) => (course ? { ...course, lecturers } : undefined),
      );
      // Candidate searches exclude assigned lecturers. The embedded syllabus
      // has its own copy of the primary and co-lecturer names.
      return Promise.all([
        qc.invalidateQueries({
          queryKey: COURSE_QUERY_KEYS.candidatesRoot(courseId),
        }),
        qc.invalidateQueries({ queryKey: [...COURSE_QUERY_KEYS.all, 'list'] }),
        qc.invalidateQueries({
          queryKey: SYLLABUS_QUERY_KEYS.courseRoot(courseId),
        }),
      ]);
    },
  });
}

export function useAddCourseLecturer(courseId: string) {
  return useLecturerMutation(
    courseId,
    (body: { lecturerId: string; isPrimary?: boolean }) =>
      addCourseLecturer(courseId, body),
  );
}

export function useUpdateCourseLecturer(courseId: string) {
  return useLecturerMutation(
    courseId,
    ({ lecturerId, isPrimary }: { lecturerId: string; isPrimary: boolean }) =>
      updateCourseLecturer(courseId, lecturerId, { isPrimary }),
  );
}

export function useRemoveCourseLecturer(courseId: string) {
  return useLecturerMutation(courseId, (lecturerId: string) =>
    removeCourseLecturer(courseId, lecturerId),
  );
}

// Every course mutation returns the full detail, so it replaces the cached detail without a refetch.
// Subject-group impact lists courses too, hence the second invalidation.
function useCourseMutation<TVars>(
  mutationFn: (vars: TVars) => Promise<CourseDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onMutate: () => getRoleGeneration(),
    onSuccess: (course, _variables, startedGeneration) => {
      if (!isSameRoleGeneration(startedGeneration)) return;
      queryClient.setQueryData(COURSE_QUERY_KEYS.detail(course.id), course);
      void queryClient.invalidateQueries({
        queryKey: [...COURSE_QUERY_KEYS.all, 'list'],
      });
      void queryClient.invalidateQueries({ queryKey: subjectGroupsQueryKey });
      void queryClient.invalidateQueries({
        queryKey: KNOWLEDGE_BLOCKS_QUERY_KEY,
      });
      void queryClient.invalidateQueries({
        queryKey: SYLLABUS_QUERY_KEYS.courseRoot(course.id),
      });
      void queryClient.invalidateQueries({
        queryKey: [...COURSE_QUERY_KEYS.all, 'search'],
      });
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
