import { describe, expect, it } from 'vitest';
import {
  bumpForRequest,
  compareHeldVersionsDesc,
  nextReleaseNumber,
  nextVersionNumber,
  parseVersionNumber,
  VERSION_BUMP,
  VERSION_NUMBER_PATTERN,
} from './version-number.js';

describe('version numbers (BR-24)', () => {
  it('accepts Major.Minor of one to three digits and nothing else', () => {
    for (const ok of ['1.0', '12.34', '999.999']) {
      expect(VERSION_NUMBER_PATTERN.test(ok)).toBe(true);
    }
    for (const bad of [
      '1',
      '1.',
      '.1',
      '1.0.0',
      'v1.0',
      '1.a',
      '1000.0',
      '1.1000',
      '',
    ]) {
      expect(VERSION_NUMBER_PATTERN.test(bad)).toBe(false);
    }
    expect(parseVersionNumber('2.7')).toEqual({ major: 2, minor: 7 });
    expect(() => parseVersionNumber('2')).toThrowError(
      expect.objectContaining({ code: 'VERSION_NUMBER_INVALID' }),
    );
  });

  it('bumps the major (minor back to 0) or the minor', () => {
    expect(nextVersionNumber('1.3', VERSION_BUMP.MAJOR)).toBe('2.0');
    expect(nextVersionNumber('1.3', VERSION_BUMP.MINOR)).toBe('1.4');
  });

  it('never accepts an imported frame reference as a new version number', () => {
    const reference = '0.1062010';
    expect(VERSION_NUMBER_PATTERN.test(reference)).toBe(false);
    expect(() => parseVersionNumber(reference)).toThrowError(
      expect.objectContaining({ code: 'VERSION_NUMBER_INVALID' }),
    );
    expect(() => nextVersionNumber(reference, VERSION_BUMP.MINOR)).toThrowError(
      expect.objectContaining({ code: 'VERSION_NUMBER_INVALID' }),
    );
  });

  describe('compareHeldVersionsDesc', () => {
    const held = (versionNumber: string) => ({
      id: versionNumber,
      versionNumber,
      status: 'ACTIVE' as const,
    });

    it('places semantic releases above frame references and breaks ties between references numerically', () => {
      const numbers = ['0.1062010', '1.9', '0.1', '0.1062011', '1.10'];
      expect(
        numbers
          .map(held)
          .sort(compareHeldVersionsDesc)
          .map((v) => v.id),
      ).toEqual(['1.10', '1.9', '0.1', '0.1062011', '0.1062010']);
    });

    it('rejects malformed held numbers even against a legacy reference', () => {
      expect(() =>
        compareHeldVersionsDesc(held('0.1062010'), held('1.1000')),
      ).toThrowError(
        expect.objectContaining({ code: 'VERSION_NUMBER_INVALID' }),
      );
    });
  });

  it('refuses a number past three digits instead of writing one the pattern would later reject', () => {
    expect(() => nextVersionNumber('999.0', VERSION_BUMP.MAJOR)).toThrowError(
      expect.objectContaining({ code: 'VERSION_NUMBER_INVALID' }),
    );
    expect(() => nextVersionNumber('1.999', VERSION_BUMP.MINOR)).toThrowError(
      expect.objectContaining({ code: 'VERSION_NUMBER_INVALID' }),
    );
  });

  it('takes a major number for a curriculum or a program-level outcome request, a minor one otherwise', () => {
    const bump = (requestType: never, targetType: never) =>
      bumpForRequest({ requestType, targetType });
    expect(bump('CURRICULUM' as never, 'PROGRAM' as never)).toBe('MAJOR');
    expect(bump('OUTCOME' as never, 'PROGRAM' as never)).toBe('MAJOR');
    expect(bump('OUTCOME' as never, 'COURSE' as never)).toBe('MINOR');
    expect(bump('PROGRAM_INFO' as never, 'PROGRAM' as never)).toBe('MINOR');
    expect(bump('SYLLABUS_CONTENT' as never, 'COURSE' as never)).toBe('MINOR');
  });

  describe('nextReleaseNumber', () => {
    it('keeps seven-digit frame references out of both release counters', () => {
      const held = ['0.1062010', null, '0.1062011', '1.9', '1.10', '2.0'];
      expect(nextReleaseNumber('1.1', held, VERSION_BUMP.MINOR)).toBe('1.11');
      expect(nextReleaseNumber('1.1', held, VERSION_BUMP.MAJOR)).toBe('3.0');
      expect(nextReleaseNumber('0.2', held, VERSION_BUMP.MINOR)).toBe('0.3');
    });

    it('can issue a correction of a legacy base in the ordinary 0.x sequence', () => {
      const base = '0.1062010';
      expect(nextReleaseNumber(base, [base], VERSION_BUMP.MINOR)).toBe('0.1');
      expect(nextReleaseNumber(base, [base], VERSION_BUMP.MAJOR)).toBe('1.0');
      expect(
        nextReleaseNumber(base, [base, '0.9', '1.1'], VERSION_BUMP.MINOR),
      ).toBe('0.10');
      expect(() =>
        nextReleaseNumber(base, ['0.999'], VERSION_BUMP.MINOR),
      ).toThrowError(
        expect.objectContaining({ code: 'VERSION_NUMBER_INVALID' }),
      );
    });

    it.each([
      '0.1000',
      '0.106201',
      '0.10620100',
      '0.106201x',
      '1.1062010',
      '00.1062010',
      'bad',
      '',
    ])(
      'rejects %j as a base or a held number even alongside imported frames',
      (invalid) => {
        for (const bump of [VERSION_BUMP.MAJOR, VERSION_BUMP.MINOR]) {
          expect(() =>
            nextReleaseNumber(invalid, ['0.1062010'], bump),
          ).toThrowError(
            expect.objectContaining({ code: 'VERSION_NUMBER_INVALID' }),
          );
          expect(() =>
            nextReleaseNumber('1.0', ['0.1062010', invalid], bump),
          ).toThrowError(
            expect.objectContaining({ code: 'VERSION_NUMBER_INVALID' }),
          );
        }
      },
    );

    it('numbers a minor release above the highest minor of the base major, numerically', () => {
      expect(
        nextReleaseNumber(
          '1.2',
          ['1.0', '1.2', '1.9', '2.0'],
          VERSION_BUMP.MINOR,
        ),
      ).toBe('1.10');
      expect(
        nextReleaseNumber('1.9', ['1.9', '1.10'], VERSION_BUMP.MINOR),
      ).toBe('1.11');
    });

    it('numbers a major release above the highest major the program holds', () => {
      expect(
        nextReleaseNumber('1.2', ['1.0', '3.1', null], VERSION_BUMP.MAJOR),
      ).toBe('4.0');
      expect(
        nextReleaseNumber('9.99', ['10.1', '9.100'], VERSION_BUMP.MAJOR),
      ).toBe('11.0');
    });

    it('rejects overflow even when the limiting number belongs to another release', () => {
      expect(() =>
        nextReleaseNumber('1.0', ['999.1'], VERSION_BUMP.MAJOR),
      ).toThrowError(
        expect.objectContaining({ code: 'VERSION_NUMBER_INVALID' }),
      );
      expect(() =>
        nextReleaseNumber('1.0', ['1.999'], VERSION_BUMP.MINOR),
      ).toThrowError(
        expect.objectContaining({ code: 'VERSION_NUMBER_INVALID' }),
      );
    });

    it('counts the base itself and ignores unnumbered rows', () => {
      expect(nextReleaseNumber('1.0', [null, null], VERSION_BUMP.MINOR)).toBe(
        '1.1',
      );
    });
  });
});
