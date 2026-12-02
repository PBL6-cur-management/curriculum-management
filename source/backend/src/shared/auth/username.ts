export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function facultyCodeFromOrgUnit(unitCode?: string | null): string {
  if (!unitCode) return '';
  const trimmed = unitCode.trim().toUpperCase();
  if (trimmed === 'KHOA_CNTT') return '102';
  const dutMatch = /^DUT-(\d+)$/.exec(trimmed);
  if (dutMatch) return dutMatch[1];
  return trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * Generates DUT-style lecturer username base: `{facultyCode}{initials}`
 * e.g. "Nguyễn Thành Thân" + KHOA_CNTT -> "102ntt"
 *      "Đinh Bá Khương" + DUT-106 -> "106dbk"
 */
export function buildLecturerUsernameBase(
  fullName: string,
  unitCode?: string | null,
): string {
  const ascii = fullName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .trim();
  const parts = ascii.split(/\s+/).filter(Boolean);
  const initials = parts.map((part) => part[0]).join('');
  const prefix = facultyCodeFromOrgUnit(unitCode);
  const combined = `${prefix}${initials}`;
  if (combined.length >= 3) return combined.slice(0, 48);
  const fallback = parts[parts.length - 1] ?? 'user';
  const withPrefix = `${prefix}${fallback}`;
  return withPrefix.length >= 3 ? withPrefix.slice(0, 48) : `nd${withPrefix}`;
}
