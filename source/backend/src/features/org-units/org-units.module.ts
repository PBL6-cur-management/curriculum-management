import { Module } from '@nestjs/common';
import { PasswordService } from '../../shared/password/password.service.js';
import { OrgUnitPersonnelService } from './org-unit-personnel.service.js';
import { OrgUnitsController } from './org-units.controller.js';
import { OrgUnitsService } from './org-units.service.js';

@Module({
  controllers: [OrgUnitsController],
  providers: [OrgUnitsService, OrgUnitPersonnelService, PasswordService],
})
export class OrgUnitsModule {}
