import { getJson, sendJson, withQuery } from '../../../shared/api/client';
import type { components, operations } from '../../../shared/api/schema';

export type CourseSummary = components['schemas']['CourseSummaryDto'];
export type CourseDetail = components['schemas']['CourseDetailDto'];
export type CoursePage = components['schemas']['CoursePageDto'];
export type CourseUsage = components['schemas']['CourseUsageDto'];
export type CourseLecturer = components['schemas']['CourseLecturerDto'];
export type CourseLecturerCandidate = Pick<
  CourseLecturer,
  'id' | 'userCode' | 'fullName' | 'username' | 'email' | 'orgUnit'
>;
export type CourseHistory = components['schemas']['CourseHistoryDto'];
export type CourseType = components['schemas']['CourseType'];
export type CourseStatus = components['schemas']['CourseStatus'];
export type DiscontinueCourseRequest =
  components['schemas']['DiscontinueCourseDto'];
export type CreateCourseRequest = components['schemas']['CreateCourseDto'];
export type UpdateCourseRequest = components['schemas']['UpdateCourseDto'];
export type CourseQuery = NonNullable<
  operations['CoursesController_list']['parameters']['query']
>;

export const COURSES_PATH = '/courses';
const coursePath = (courseId: string) =>
  `${COURSES_PATH}/${encodeURIComponent(courseId)}`;

export const COURSE_ACTION = {
  DISCONTINUE: 'discontinue',
  REOPEN: 'reopen',
  CANCEL: 'cancel',
} as const;
export type CourseAction = (typeof COURSE_ACTION)[keyof typeof COURSE_ACTION];

export const fetchCourses = (query: CourseQuery) =>
  getJson<CoursePage>(withQuery(COURSES_PATH, { ...query }));
export const fetchCourse = (courseId: string) =>
  getJson<CourseDetail>(coursePath(courseId));
export const fetchCourseHistory = (courseId: string) =>
  getJson<CourseHistory>(`${coursePath(courseId)}/history`);
export const fetchCourseLecturerCandidates = (courseId: string, search: string) =>
  getJson<CourseLecturerCandidate[]>(
    withQuery(`${coursePath(courseId)}/lecturer-candidates`, {
      q: search.trim() || undefined,
    }),
  );
export const addCourseLecturer = (
  courseId: string,
  body: { lecturerId: string; isPrimary?: boolean },
) => sendJson<CourseLecturer[]>('POST', `${coursePath(courseId)}/lecturers`, body);
export const updateCourseLecturer = (
  courseId: string,
  lecturerId: string,
  body: { isPrimary: boolean },
) =>
  sendJson<CourseLecturer[]>(
    'PATCH',
    `${coursePath(courseId)}/lecturers/${encodeURIComponent(lecturerId)}`,
    body,
  );
export const removeCourseLecturer = (courseId: string, lecturerId: string) =>
  sendJson<CourseLecturer[]>(
    'DELETE',
    `${coursePath(courseId)}/lecturers/${encodeURIComponent(lecturerId)}`,
  );
export const createCourse = (body: CreateCourseRequest) =>
  sendJson<CourseDetail>('POST', COURSES_PATH, body);
export const updateCourse = (courseId: string, body: UpdateCourseRequest) =>
  sendJson<CourseDetail>('PATCH', coursePath(courseId), body);
// Only discontinue takes a body: the replacement course, related in the same step (D11).
export const changeCourseStatus = (
  courseId: string,
  action: CourseAction,
  body?: DiscontinueCourseRequest,
) => sendJson<CourseDetail>('POST', `${coursePath(courseId)}/${action}`, body);
