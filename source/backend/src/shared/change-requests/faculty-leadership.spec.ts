import { describe, expect, it } from 'vitest';
import { activeFacultyLeadershipWhere } from './faculty-leadership.js';

describe('faculty leadership holder eligibility', () => {
  it('requires current dates even for a matching system or faculty assignment', () => {
    const today = new Date('2026-10-20');
    expect(activeFacultyLeadershipWhere('f1', today)).toMatchObject({
      AND: [
        {
          validFrom: { lte: today },
          OR: [{ validTo: null }, { validTo: { gte: today } }],
        },
        {
          OR: [
            { scopeType: 'SYSTEM' },
            { scopeType: 'UNIT', scopeUnitId: 'f1' },
          ],
        },
      ],
    });
  });
});
