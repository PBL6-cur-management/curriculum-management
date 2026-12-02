-- Add dedicated `major.manage` permission for Major catalog management (default: R1 only; others view-only via `program.view`).
INSERT INTO "Permission" ("id", "permissionCode", "permissionName", "functionGroup", "source", "createdAt", "updatedAt")
VALUES (
  'perm_major_manage_001',
  'major.manage',
  'Quản lý danh mục ngành đào tạo',
  'PROGRAM',
  'FEEDBACK 5.1',
  NOW(),
  NOW()
)
ON CONFLICT ("permissionCode") DO NOTHING;

INSERT INTO "RolePermission" ("id", "roleId", "permissionId", "mode", "scope", "createdAt", "updatedAt")
SELECT
  'rp_r1_major_manage_001',
  r."id",
  p."id",
  'DIRECT',
  'ALL',
  NOW(),
  NOW()
FROM "Role" r
JOIN "Permission" p ON p."permissionCode" = 'major.manage'
WHERE r."roleCode" = 'R1'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
