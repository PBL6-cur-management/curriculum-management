import { Prisma } from '../../generated/prisma/client.js';
import { HOME_FACULTY_CODE } from '../org-units/home-faculty.js';

export const AUTO_CODE_RETRY_ATTEMPTS = 5;

export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (ch) => (ch === 'đ' ? 'd' : 'D'));
}

export function initialsCode(name: string, maxLen = 10): string {
  const words =
    stripVietnameseDiacritics(name)
      .toUpperCase()
      .match(/[A-Z0-9]+/g) ?? [];
  if (words.length === 0) return 'X';
  if (words.length === 1) return words[0].slice(0, maxLen);
  return words
    .map((word) => word[0])
    .join('')
    .slice(0, maxLen);
}

export function facultyPrefix3(unitCode: string | null | undefined): string {
  if (unitCode === HOME_FACULTY_CODE) return '102';
  const match = unitCode?.match(/(\d{3})/);
  return match ? match[1] : '999';
}

export function nextSequentialCode(
  existing: Iterable<string>,
  prefix: string,
  width: number,
  maxSeq = 999_999,
): string {
  const taken = new Set<string>();
  for (const code of existing) taken.add(code.toUpperCase());
  const upperPrefix = prefix.toUpperCase();
  for (let seq = 1; seq <= maxSeq; seq += 1) {
    const num = width > 0 ? String(seq).padStart(width, '0') : String(seq);
    const candidate = `${upperPrefix}${num}`;
    if (!taken.has(candidate)) return candidate;
  }
  throw new Error(`Exhausted auto-generated code space for prefix ${prefix}`);
}

export function uniqueCode(
  base: string,
  existing: Iterable<string>,
  maxLen: number,
  separator = '_',
): string {
  const taken = new Set<string>();
  for (const code of existing) taken.add(code.toUpperCase());
  const clean = base.trim().toUpperCase().slice(0, maxLen) || 'CODE';
  if (!taken.has(clean)) return clean;
  for (let seq = 2; seq <= 99_999; seq += 1) {
    const suffix = `${separator}${seq}`;
    const candidate = `${clean.slice(0, Math.max(1, maxLen - suffix.length))}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
  throw new Error(`Exhausted unique code candidates for base ${base}`);
}

// DUT semester code convention: YY + term suffix (1→10, 2→20, 3/Hè→21, 4→30).
const TERM_SUFFIX: Record<number, string> = {
  1: '10',
  2: '20',
  3: '21',
  4: '30',
};

export function semesterCodeFor(
  academicYear: string,
  termInYear: number,
): string {
  const yearMatch = academicYear.match(/(\d{4})/);
  const yy = yearMatch
    ? yearMatch[1].slice(-2)
    : String(new Date().getUTCFullYear()).slice(-2);
  const suffix = TERM_SUFFIX[termInYear] ?? `${termInYear}0`;
  return `${yy}${suffix}`;
}

export function cohortCodeFor(intakeYear: number): string {
  return `K${intakeYear}`;
}

export function isPrismaUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
