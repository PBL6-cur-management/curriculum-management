import { describe, it, expect, vi } from 'vitest';
import { AccessContext } from '../../shared/authz/access-context.js';
import { OrgUnitPersonnelService } from './org-unit-personnel.service.js';

function setup() {
  const db = {
    orgUnit: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ id: 'pdt', unitCode: 'PDT', unitType: 'OFFICE' }),
    },
    roleAssignment: {
      findFirst: vi
        .fn()
        .mockResolvedValueOnce({ id: 'leader' })
        .mockResolvedValueOnce({ id: 'leader' })
        .mockResolvedValue(null),
      update: vi.fn(),
    },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
    work(db),
  );
  return { db, service: new OrgUnitPersonnelService(db as never, {} as never) };
}
describe('OrgUnitPersonnelService', () => {
  it('denies student access before looking up unit personnel', async () => {
    const { db, service } = setup();
    await expect(
      service.getPersonnel('pdt', new AccessContext('user', [], 'R6')),
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    expect(db.orgUnit.findUnique).not.toHaveBeenCalled();
  });
  it('rolls back loss of the last active R1 under the role lock', async () => {
    const { db, service } = setup();
    await expect(
      service.removeLeader('pdt', 'leader', 'admin'),
    ).rejects.toMatchObject({ code: 'LAST_ACTIVE_R1', status: 409 });
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      db.roleAssignment.update.mock.invocationCallOrder[0],
    );
    expect(db.roleAssignment.findFirst.mock.calls[2][0].where).toMatchObject({
      role: { roleCode: 'R1' },
      revokedAt: null,
      user: { status: 'ACTIVE' },
    });
  });
});
