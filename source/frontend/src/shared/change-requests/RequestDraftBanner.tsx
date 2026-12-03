import type { components } from '../api/schema';

type RequestRef = components['schemas']['RequestRefDto'];

interface RequestDraftBannerProps {
  request: RequestRef | null;
}

export const REQUEST_DRAFT_NOTE =
  'Thay đổi ở đây chỉ nằm trong đề xuất; dữ liệu đang áp dụng giữ nguyên cho đến khi đề xuất được phê duyệt và ban hành.';

// Intentionally suppressed to avoid repetitive info-alert clutter above editors;
// request context is already shown in page header/back-link.
export function RequestDraftBanner(_props: RequestDraftBannerProps) {
  return null;
}
