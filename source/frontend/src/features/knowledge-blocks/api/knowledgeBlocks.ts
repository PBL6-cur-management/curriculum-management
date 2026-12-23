import { getJson, sendJson, withQuery } from '../../../shared/api/client';
import type { components } from '../../../shared/api/schema';

type Schemas = components['schemas'];

export type KnowledgeBlockItem = Schemas['KnowledgeBlockItemDto'];
// The server appends new blocks after the highest existing sort order.
export type CreateKnowledgeBlockInput = Omit<
  Schemas['CreateKnowledgeBlockDto'],
  'sortOrder'
>;
export type UpdateKnowledgeBlockInput = Schemas['UpdateKnowledgeBlockDto'];
export type DirectorRoutingCourse = Schemas['DirectorRoutingCourseDto'];

export const listKnowledgeBlocks = () =>
  getJson<KnowledgeBlockItem[]>('/knowledge-blocks');

export const createKnowledgeBlock = (body: CreateKnowledgeBlockInput) =>
  sendJson<KnowledgeBlockItem>('POST', '/knowledge-blocks', body);

export const updateKnowledgeBlock = (
  id: string,
  body: UpdateKnowledgeBlockInput,
) =>
  sendJson<KnowledgeBlockItem>(
    'PATCH',
    `/knowledge-blocks/${encodeURIComponent(id)}`,
    body,
  );

export const deleteKnowledgeBlock = (id: string) =>
  sendJson<void>('DELETE', `/knowledge-blocks/${encodeURIComponent(id)}`);

export const setBlockDirectorApproval = (
  id: string,
  requiresDirectorApproval: boolean,
  resetCourseOverrides = false,
) =>
  sendJson<KnowledgeBlockItem>(
    'PATCH',
    `/knowledge-blocks/${encodeURIComponent(id)}/director-routing`,
    { requiresDirectorApproval, resetCourseOverrides },
  );

export const listDirectorRoutingCourses = (params: {
  blockId?: string;
  q?: string;
}) =>
  getJson<DirectorRoutingCourse[]>(
    withQuery('/knowledge-blocks/director-routing/courses', params),
  );

export const setCourseDirectorOverride = (
  courseId: string,
  requiresDirectorApprovalOverride: boolean | null,
) =>
  sendJson<DirectorRoutingCourse>(
    'PATCH',
    `/knowledge-blocks/director-routing/courses/${encodeURIComponent(courseId)}`,
    { requiresDirectorApprovalOverride },
  );
