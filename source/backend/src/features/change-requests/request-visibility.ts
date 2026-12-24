import {
  ChangeRequestStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { visibleWhere } from '../../shared/releases/request-visibility.js';
export { visibleWhere };
import {
  delegatedVisibleWhere,
  type DelegatedVisibilityDb,
} from '../../shared/change-requests/delegation-authority.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { todayDate } from '../../shared/time/today.js';
import { CHANGE_REQUEST_ERRORS } from './change-request-feature.errors.js';

export async function visibleOrDelegatedWhere(
  db: DelegatedVisibilityDb,
  id: string,
  access: AccessContext,
): Promise<Prisma.ChangeRequestWhereInput> {
  const delegated = await delegatedVisibleWhere(
    db,
    access.userId,
    todayDate(),
    id,
  );
  return { OR: [visibleWhere(access), ...delegated] };
}

// What the services that act on a request (documents, items, submit, withdraw) need to know about it.
export const REQUEST_CORE_SELECT = {
  id: true,
  requestCode: true,
  title: true,
  requestType: true,
  targetType: true,
  courseId: true,
  programId: true,
  subjectGroupId: true,
  createdById: true,
  status: true,
  submissionRound: true,
  origin: true,
  basisDocumentNumber: true,
} as const satisfies Prisma.ChangeRequestSelect;
export type RequestCore = Prisma.ChangeRequestGetPayload<{
  select: typeof REQUEST_CORE_SELECT;
}>;

// A request outside the caller's visibility answers 404, not 403: another user's private draft does not exist for them.
// A delegate also sees the requests a grant lets them decide (F-25), and nothing else of the delegator's scope.
export async function findVisibleRequest(
  db: DelegatedVisibilityDb,
  id: string,
  access: AccessContext,
): Promise<RequestCore> {
  const row = await db.changeRequest.findFirst({
    where: { id, ...(await visibleOrDelegatedWhere(db, id, access)) },
    select: REQUEST_CORE_SELECT,
  });
  if (!row) {
    throw new AppException(CHANGE_REQUEST_ERRORS.REQUEST_NOT_FOUND);
  }
  return row;
}

export const isFinished = (status: ChangeRequestStatus): boolean =>
  status === ChangeRequestStatus.EFFECTIVE ||
  status === ChangeRequestStatus.REJECTED ||
  status === ChangeRequestStatus.WITHDRAWN;
