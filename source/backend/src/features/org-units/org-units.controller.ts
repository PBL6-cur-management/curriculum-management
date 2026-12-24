import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { CurrentAccess } from '../../shared/authz/current-access.decorator.js';
import { CurrentUser } from '../../shared/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../../shared/auth/authenticated-user.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { RequirePermission } from '../../shared/authz/require-permission.decorator.js';
import { AnyAuthenticated } from '../../shared/authz/any-authenticated.decorator.js';
import { ExcludePublicDemo } from '../../shared/authz/exclude-public-demo.decorator.js';
import { CreateOrgUnitDto } from './create-org-unit.dto.js';
import {
  AddedOrgUnitMemberDto,
  AddOrgUnitMemberDto,
  AppointOrgUnitLeaderDto,
  OrgUnitLeaderDto,
  OrgUnitMemberDto,
  OrgUnitPersonnelDto,
  UpdateOrgUnitLeaderDto,
  UpdateOrgUnitMemberDto,
} from './org-unit-personnel.dto.js';
import { OrgUnitPersonnelService } from './org-unit-personnel.service.js';
import { OrgUnitQueryDto } from './org-unit-query.dto.js';
import { UpdateOrgUnitDto } from './update-org-unit.dto.js';
import { OrgUnitDto } from './org-unit.dto.js';
import { OrgUnitsService } from './org-units.service.js';

@ApiTags('org-units')
@ApiCookieAuth()
@Controller('org-units')
@ExcludePublicDemo()
export class OrgUnitsController {
  constructor(
    private readonly orgUnits: OrgUnitsService,
    private readonly personnel: OrgUnitPersonnelService,
  ) {}

  @Get()
  @ExcludePublicDemo(false)
  @AnyAuthenticated()
  @ApiOkResponse({ type: [OrgUnitDto] })
  list(@Query() query: OrgUnitQueryDto): Promise<OrgUnitDto[]> {
    return this.orgUnits.list(query);
  }

  @Post()
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiCreatedResponse({ type: OrgUnitDto })
  create(
    @Body() dto: CreateOrgUnitDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.orgUnits.create(dto, actor.id);
  }

  @Patch(':unitId')
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiOkResponse({ type: OrgUnitDto })
  update(
    @Param('unitId') unitId: string,
    @Body() dto: UpdateOrgUnitDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.orgUnits.update(unitId, dto, actor.id);
  }

  @Post(':unitId/deactivate')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiOkResponse({ type: OrgUnitDto })
  deactivate(
    @Param('unitId') unitId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.orgUnits.deactivate(unitId, actor.id);
  }

  @Post(':unitId/activate')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiOkResponse({ type: OrgUnitDto })
  activate(
    @Param('unitId') unitId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.orgUnits.activate(unitId, actor.id);
  }

  @Get(':unitId/personnel')
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiOkResponse({ type: OrgUnitPersonnelDto })
  getPersonnel(
    @Param('unitId') unitId: string,
    @CurrentAccess() access: AccessContext,
  ): Promise<OrgUnitPersonnelDto> {
    return this.personnel.getPersonnel(unitId, access);
  }

  @Post(':unitId/members')
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiCreatedResponse({ type: AddedOrgUnitMemberDto })
  addMember(
    @Param('unitId') unitId: string,
    @Body() dto: AddOrgUnitMemberDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AddedOrgUnitMemberDto> {
    return this.personnel.addMember(unitId, dto, actor.id);
  }

  @Patch(':unitId/members/:userId')
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiOkResponse({ type: OrgUnitMemberDto })
  updateMember(
    @Param('unitId') unitId: string,
    @Param('userId') userId: string,
    @Body() dto: UpdateOrgUnitMemberDto,
  ): Promise<OrgUnitMemberDto> {
    return this.personnel.updateMember(unitId, userId, dto);
  }

  @Delete(':unitId/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  removeMember(
    @Param('unitId') unitId: string,
    @Param('userId') userId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.personnel.removeMember(unitId, userId, actor.id);
  }

  @Post(':unitId/leaders')
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiCreatedResponse({ type: OrgUnitLeaderDto })
  appointLeader(
    @Param('unitId') unitId: string,
    @Body() dto: AppointOrgUnitLeaderDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrgUnitLeaderDto> {
    return this.personnel.appointLeader(unitId, dto, actor.id);
  }

  @Patch(':unitId/leaders/:assignmentId')
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiOkResponse({ type: OrgUnitLeaderDto })
  updateLeader(
    @Param('unitId') unitId: string,
    @Param('assignmentId') assignmentId: string,
    @Body() dto: UpdateOrgUnitLeaderDto,
  ): Promise<OrgUnitLeaderDto> {
    return this.personnel.updateLeader(unitId, assignmentId, dto);
  }

  @Delete(':unitId/leaders/:assignmentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  removeLeader(
    @Param('unitId') unitId: string,
    @Param('assignmentId') assignmentId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.personnel.removeLeader(unitId, assignmentId, actor.id);
  }
}
