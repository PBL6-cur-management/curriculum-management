import { describe, expect, it } from 'vitest';
import {
  cohortCodeFor,
  facultyPrefix3,
  initialsCode,
  nextSequentialCode,
  semesterCodeFor,
  stripVietnameseDiacritics,
  uniqueCode,
} from './auto-code.js';

describe('auto-code helpers', () => {
  it('strips Vietnamese diacritics including đ/Đ', () => {
    expect(stripVietnameseDiacritics('Đồ án Kỹ thuật phần mềm')).toBe(
      'Do an Ky thuat phan mem',
    );
  });

  it('derives initials from multi-word names and slices single-word names', () => {
    expect(initialsCode('Hệ thống thông tin')).toBe('HTTT');
    expect(initialsCode('Công nghệ phần mềm đặc thù', 4)).toBe('CNPM');
    expect(initialsCode('An ninh mạng')).toBe('ANM');
    expect(initialsCode('Khoa', 6)).toBe('KHOA');
    expect(initialsCode('---')).toBe('X');
  });

  it('maps DUT faculty unit codes to 3-digit course prefixes', () => {
    expect(facultyPrefix3('KHOA_CNTT')).toBe('102');
    expect(facultyPrefix3('DUT-106')).toBe('106');
    expect(facultyPrefix3('DUT-013')).toBe('013');
    expect(facultyPrefix3('PHONG_DT')).toBe('999');
    expect(facultyPrefix3(null)).toBe('999');
  });

  it('picks the lowest unused sequential code with or without zero-padding', () => {
    expect(nextSequentialCode(['1020001', '1020002'], '102', 4)).toBe(
      '1020003',
    );
    expect(nextSequentialCode(['1020001', '1020003'], '102', 4)).toBe(
      '1020002',
    );
    expect(nextSequentialCode(['PLO1', 'PLO2'], 'PLO', 0)).toBe('PLO3');
    expect(nextSequentialCode(['TC1'], 'TC', 0)).toBe('TC2');
    expect(nextSequentialCode(['TD01', 'TD02'], 'TD', 2)).toBe('TD03');
  });

  it('deduplicates codes respecting max length', () => {
    expect(uniqueCode('HTTT', [], 10)).toBe('HTTT');
    expect(uniqueCode('HTTT', ['HTTT'], 10)).toBe('HTTT_2');
    expect(uniqueCode('HTTT', ['HTTT', 'HTTT_2'], 6)).toBe('HTTT_3');
    expect(uniqueCode('ABCDEF', ['ABCDEF'], 6, '-')).toBe('ABCD-2');
  });

  it('generates DUT semester codes (including term 3 Hè -> YY21)', () => {
    expect(semesterCodeFor('2026-2027', 1)).toBe('2610');
    expect(semesterCodeFor('2026-2027', 2)).toBe('2620');
    expect(semesterCodeFor('2026-2027', 3)).toBe('2621');
    expect(semesterCodeFor('2026-2027', 4)).toBe('2630');
  });

  it('generates DUT cohort codes', () => {
    expect(cohortCodeFor(2027)).toBe('K2027');
  });
});
