// Versions without a separate decision document show a clear placeholder.
export const NO_DECISION_LABEL = 'Chưa có văn bản phê duyệt';

export const formatDecisionNumber = (value: string | null | undefined) =>
  value?.trim() ? value : NO_DECISION_LABEL;
