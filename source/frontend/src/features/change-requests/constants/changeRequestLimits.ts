// Mirrors the backend CHANGE_REQUEST_LIMITS; the server decides, these only pre-check the form.
export const TITLE_MAX = 200;
export const REASON_MAX = 4000;
export const BASIS_NUMBER_MAX = 100;
export const TARGET_SEARCH_DEBOUNCE_MS = 300;
export const DATE_WIRE_FORMAT = 'YYYY-MM-DD';
// Hint for the file picker only; the server checks extension and file signature.
export const DOCUMENT_ACCEPT = '.pdf,.docx,.xlsx,.png,.jpg,.jpeg';
export const DOCUMENT_ALLOWED_EXTENSIONS = DOCUMENT_ACCEPT.split(',');
export const DOCUMENT_MAX_SIZE_MB = 50;
export const DOCUMENT_MAX_SIZE_BYTES = DOCUMENT_MAX_SIZE_MB * 1024 * 1024;
