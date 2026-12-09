import { expect, it } from 'vitest';
import { wrapCourseLabel } from './wrapCourseLabel';

const measure = (text: string) => Array.from(text).length;

it('wraps Vietnamese syllables only at spaces', () => {
  expect(wrapCourseLabel('Cấu trúc dữ liệu và giải thuật', 20, measure)).toBe(
    'Cấu trúc dữ liệu và\ngiải thuật',
  );
  expect(wrapCourseLabel('Kỹ thuật phần mềm', 12, measure)).toBe(
    'Kỹ thuật\nphần mềm',
  );
});

it('ellipsizes a long name within two name lines without cutting a word', () => {
  const result = wrapCourseLabel(
    'Phân tích thiết kế và phát triển phần mềm nâng cao',
    18,
    measure,
  );
  expect(result).toBe('Phân tích thiết kế\nvà phát triển…');
  expect(result.split('\n')).toHaveLength(2);
  expect(result.split('\n').every((line) => measure(line) <= 18)).toBe(true);
});

it('handles empty names, repeated whitespace and an oversized word', () => {
  expect(wrapCourseLabel('  ', 10, measure)).toBe('');
  expect(wrapCourseLabel('  Kỹ   thuật\nphần mềm  ', 12, measure)).toBe(
    'Kỹ thuật\nphần mềm',
  );
  expect(wrapCourseLabel('VeryLongUnbrokenWord', 8, measure)).toBe('…');
});
