import { describe, expect, it } from 'vitest';
import { INTEGRATION_RESOURCES } from './integration.constants.js';
import {
  generateIntegrationKey,
  hashIntegrationKey,
} from './integration-key.js';

describe('integration access (F-21)', () => {
  it('issues random prefixed keys and stores only their SHA-256', () => {
    const first = generateIntegrationKey();
    const second = generateIntegrationKey();
    expect(first.key).toMatch(/^ddut_/);
    expect(first.key).not.toBe(second.key);
    expect(first.keyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIntegrationKey(first.key)).toBe(first.keyHash);
  });

  it('exposes only the four curriculum integration resources', () => {
    expect([...INTEGRATION_RESOURCES]).toEqual([
      'PROGRAM_VERSION',
      'SYLLABUS',
      'COURSE_CATALOG',
      'COURSE_DETAIL',
    ]);
  });
});
