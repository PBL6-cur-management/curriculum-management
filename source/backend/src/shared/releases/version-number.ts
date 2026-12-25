import type {
  ChangeRequest,
  ChangeRequestType,
  ChangeTargetType,
} from '../../generated/prisma/client.js';
import { AppException } from '../exception/app.exception.js';
import { RELEASE_ERRORS } from './release.errors.js';
import {
  compareProgramVersionsDesc,
  type SortableProgramVersion,
} from './version-sort.js';

export const VERSION_NUMBER_PATTERN = /^\d{1,3}\.\d{1,3}$/;
export const STORED_VERSION_NUMBER_PATTERN =
  /^(?:\d{1,3}\.\d{1,3}(?:\.\d{1,3})?|0\.\d{4,10})$/;
export const FIRST_VERSION_NUMBER = '1.0';

// Historical 0.<MaKhung> references use the seven-digit FRAME_CODE from
// prisma/seed-data/dut/extract/program-map.ts. Only persisted values may use it.
const LEGACY_FRAME_REFERENCE = /^0\.\d{7}$/;

export const VERSION_BUMP = { MAJOR: 'MAJOR', MINOR: 'MINOR' } as const;
export type VersionBump = (typeof VERSION_BUMP)[keyof typeof VERSION_BUMP];

export function parseVersionNumber(value: string): {
  major: number;
  minor: number;
} {
  if (!VERSION_NUMBER_PATTERN.test(value)) {
    throw new AppException(RELEASE_ERRORS.VERSION_NUMBER_INVALID);
  }
  const [major, minor] = value.split('.').map(Number);
  return { major, minor };
}

function heldNumber(value: string | null) {
  if (value === null)
    throw new AppException(RELEASE_ERRORS.VERSION_NUMBER_INVALID);
  return LEGACY_FRAME_REFERENCE.test(value) ? null : parseVersionNumber(value);
}

// At equal effective dates a frame reference predates even a 0.x release.
// Keep the existing numeric, status and id ordering within each kind.
export function compareHeldVersionsDesc(
  a: SortableProgramVersion,
  b: SortableProgramVersion,
): number {
  const aLegacy = heldNumber(a.versionNumber) === null;
  const bLegacy = heldNumber(b.versionNumber) === null;
  if (aLegacy !== bLegacy) return aLegacy ? 1 : -1;
  return compareProgramVersionsDesc(a, b);
}

export function nextVersionNumber(base: string, bump: VersionBump): string {
  const { major, minor } = parseVersionNumber(base);
  const next =
    bump === VERSION_BUMP.MAJOR ? `${major + 1}.0` : `${major}.${minor + 1}`;
  if (!VERSION_NUMBER_PATTERN.test(next)) {
    throw new AppException(RELEASE_ERRORS.VERSION_NUMBER_INVALID);
  }
  return next;
}

// BR-24: a structural change (curriculum, program-level outcomes) takes a new major number, the rest a minor one.
export function bumpForRequest(
  request: Pick<ChangeRequest, 'requestType' | 'targetType'>,
): VersionBump {
  return isMajorChange(request.requestType, request.targetType)
    ? VERSION_BUMP.MAJOR
    : VERSION_BUMP.MINOR;
}

function isMajorChange(
  type: ChangeRequestType,
  target: ChangeTargetType,
): boolean {
  return type === 'CURRICULUM' || (type === 'OUTCOME' && target === 'PROGRAM');
}

// The number of the next release on top of `base`, among the numbers the program already holds.
// A major change takes the highest major plus one; a minor one the highest minor of the base's major plus one.
// Numeric, never lexical: "1.10" is above "1.9". A correction is a minor release of the version it corrects.
export function nextReleaseNumber(
  base: string,
  existing: readonly (string | null)[],
  bump: VersionBump,
): string {
  // A correction of an imported frame starts at 0.1 or follows the highest
  // real 0.x minor. The frame code itself never consumes a release number.
  const { major, minor } = heldNumber(base) ?? { major: 0, minor: 0 };
  let highestMajor = major;
  let highestMinor = minor;
  for (const value of existing) {
    if (value === null) continue;
    const held = heldNumber(value);
    if (!held) continue;
    highestMajor = Math.max(highestMajor, held.major);
    if (held.major === major) highestMinor = Math.max(highestMinor, held.minor);
  }
  return bump === VERSION_BUMP.MAJOR
    ? nextVersionNumber(`${highestMajor}.0`, bump)
    : nextVersionNumber(`${major}.${highestMinor}`, bump);
}
