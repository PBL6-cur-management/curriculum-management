import { OrgUnitType } from '../../src/generated/prisma/client.js';
import { HOME_FACULTY_CODE } from '../../src/shared/org-units/home-faculty.js';

export const ORG_UNIT_CODES = {
  UNIVERSITY: 'DHBK',
  FACULTY_IT: HOME_FACULTY_CODE,
  ACADEMIC_OFFICE: 'PDT',
} as const;

export const SEED_ORG_UNITS = [
  {
    unitCode: ORG_UNIT_CODES.UNIVERSITY,
    unitName: 'Trường Đại học Bách khoa – Đại học Đà Nẵng',
    unitType: OrgUnitType.UNIVERSITY,
    parentCode: null,
  },
  {
    unitCode: ORG_UNIT_CODES.FACULTY_IT,
    unitName: 'Khoa Công nghệ Thông tin',
    unitType: OrgUnitType.FACULTY,
    parentCode: ORG_UNIT_CODES.UNIVERSITY,
  },
  {
    unitCode: ORG_UNIT_CODES.ACADEMIC_OFFICE,
    unitName: 'Phòng Đào tạo và Bảo đảm chất lượng',
    unitType: OrgUnitType.OFFICE,
    parentCode: ORG_UNIT_CODES.UNIVERSITY,
  },
] as const;
