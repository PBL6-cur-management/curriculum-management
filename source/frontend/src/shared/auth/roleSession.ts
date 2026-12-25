// Tracks active role/session transitions so late-resolving mutations from a
// previous role never write stale data into the next role's React Query cache.
let roleGeneration = 0;

export function getRoleGeneration(): number {
  return roleGeneration;
}

export function bumpRoleGeneration(): number {
  roleGeneration += 1;
  return roleGeneration;
}

export function isSameRoleGeneration(startedGeneration: number): boolean {
  return startedGeneration === roleGeneration;
}
