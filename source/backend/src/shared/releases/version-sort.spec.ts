import { describe, expect, it } from 'vitest';
import { ProgramVersionStatus } from '../../generated/prisma/client.js';
import { sortProgramVersionsDesc } from './version-sort.js';

describe('sortProgramVersionsDesc', () => {
  it('sorts versions numerically newest-first with unnumbered drafts on top', () => {
    const input = [
      { id: 'v3', versionNumber: '3.0', status: ProgramVersionStatus.HISTORICAL },
      { id: 'v5', versionNumber: '5.0', status: ProgramVersionStatus.HISTORICAL },
      { id: 'v14', versionNumber: '14.0', status: ProgramVersionStatus.ACTIVE },
      { id: 'v9', versionNumber: '9.0', status: ProgramVersionStatus.HISTORICAL },
      { id: 'v10', versionNumber: '10.0', status: ProgramVersionStatus.HISTORICAL },
      { id: 'vDraft', versionNumber: null, status: ProgramVersionStatus.DRAFT },
      { id: 'v1', versionNumber: '1.0', status: ProgramVersionStatus.HISTORICAL },
      { id: 'v2', versionNumber: '2.0', status: ProgramVersionStatus.HISTORICAL },
      { id: 'v13', versionNumber: '13.0', status: ProgramVersionStatus.HISTORICAL },
    ];
    expect(sortProgramVersionsDesc(input).map((v) => v.versionNumber)).toEqual([
      null,
      '14.0',
      '13.0',
      '10.0',
      '9.0',
      '5.0',
      '3.0',
      '2.0',
      '1.0',
    ]);
  });
});
