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
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { AnyAuthenticated } from '../../shared/authz/any-authenticated.decorator.js';
import { CurrentAccess } from '../../shared/authz/current-access.decorator.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { RequirePermission } from '../../shared/authz/require-permission.decorator.js';
import {
  CreateKnowledgeBlockDto,
  DirectorRoutingCourseDto,
  KnowledgeBlockItemDto,
  UpdateBlockDirectorRoutingDto,
  UpdateCourseDirectorOverrideDto,
  UpdateKnowledgeBlockDto,
} from './knowledge-block.dto.js';
import { KnowledgeBlocksService } from './knowledge-blocks.service.js';

@ApiTags('knowledge-blocks')
@ApiCookieAuth()
@Controller('knowledge-blocks')
export class KnowledgeBlocksController {
  constructor(private readonly service: KnowledgeBlocksService) {}

  @Get()
  @AnyAuthenticated()
  @ApiOkResponse({ type: [KnowledgeBlockItemDto] })
  list() {
    return this.service.list();
  }

  @Post()
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiCreatedResponse({ type: KnowledgeBlockItemDto })
  create(
    @Body() dto: CreateKnowledgeBlockDto,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.service.create(dto, access.userId);
  }

  @Get('director-routing/courses')
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiOkResponse({ type: [DirectorRoutingCourseDto] })
  listDirectorRoutingCourses(
    @Query('blockId') blockId?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listDirectorRoutingCourses(blockId, q);
  }

  @Patch('director-routing/courses/:courseId')
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiOkResponse({ type: DirectorRoutingCourseDto })
  setCourseDirectorOverride(
    @Param('courseId') courseId: string,
    @Body() dto: UpdateCourseDirectorOverrideDto,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.service.setCourseDirectorOverride(courseId, dto, access.userId);
  }

  @Patch(':id')
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiOkResponse({ type: KnowledgeBlockItemDto })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateKnowledgeBlockDto,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.service.update(id, dto, access.userId);
  }

  @Patch(':id/director-routing')
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiOkResponse({ type: KnowledgeBlockItemDto })
  setBlockDirectorApproval(
    @Param('id') id: string,
    @Body() dto: UpdateBlockDirectorRoutingDto,
    @CurrentAccess() access: AccessContext,
  ) {
    return this.service.setBlockDirectorApproval(id, dto, access.userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermission(PERMISSIONS.ORG_UNIT_MANAGE)
  @ApiNoContentResponse()
  remove(@Param('id') id: string, @CurrentAccess() access: AccessContext) {
    return this.service.remove(id, access.userId);
  }
}
