import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { CourseStatus, Prisma } from '../../generated/prisma/client.js';
import { toWireDecimal } from '../../shared/decimal/decimal.js';
import { COMMON_ERRORS } from '../../shared/exception/error-codes.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { mapUniqueViolation } from '../../shared/prisma/unique-violation.js';
import {
  CreateKnowledgeBlockDto,
  DirectorRoutingCourseDto,
  KnowledgeBlockItemDto,
  UpdateBlockDirectorRoutingDto,
  UpdateCourseDirectorOverrideDto,
  UpdateKnowledgeBlockDto,
} from './knowledge-block.dto.js';

export const KNOWLEDGE_BLOCK_ERRORS = {
  NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    code: 'KNOWLEDGE_BLOCK_NOT_FOUND',
    message: 'Không tìm thấy khối kiến thức.',
  },
  CODE_TAKEN: {
    status: HttpStatus.CONFLICT,
    code: 'KNOWLEDGE_BLOCK_CODE_TAKEN',
    message: 'Mã khối kiến thức đã tồn tại.',
  },
  COURSE_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    code: 'COURSE_NOT_FOUND',
    message: 'Không tìm thấy học phần.',
  },
} as const;

@Injectable()
export class KnowledgeBlocksService {
  private readonly logger = new Logger(KnowledgeBlocksService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<KnowledgeBlockItemDto[]> {
    const rows = await this.prisma.knowledgeBlock.findMany({
      orderBy: [{ sortOrder: 'asc' }, { blockCode: 'asc' }],
      include: { _count: { select: { courses: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      blockCode: row.blockCode,
      blockName: row.blockName,
      requiredCredits: row.requiredCredits
        ? toWireDecimal(row.requiredCredits)
        : null,
      requiresDirectorApproval: row.requiresDirectorApproval,
      sortOrder: row.sortOrder,
      courseCount: row._count.courses,
    }));
  }

  async create(
    dto: CreateKnowledgeBlockDto,
    actorId: string,
  ): Promise<KnowledgeBlockItemDto> {
    const maxSort = await this.prisma.knowledgeBlock.aggregate({
      _max: { sortOrder: true },
    });
    const row = await this.prisma.knowledgeBlock
      .create({
        data: {
          blockCode: dto.blockCode,
          blockName: dto.blockName,
          requiredCredits:
            dto.requiredCredits != null
              ? new Prisma.Decimal(dto.requiredCredits)
              : null,
          requiresDirectorApproval: dto.requiresDirectorApproval ?? true,
          sortOrder: dto.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 1,
        },
        include: { _count: { select: { courses: true } } },
      })
      .catch((error: unknown) => {
        throw mapUniqueViolation(
          error,
          KNOWLEDGE_BLOCK_ERRORS.CODE_TAKEN,
          'blockCode',
        );
      });
    this.logger.log(`Knowledge block ${row.blockCode} created by ${actorId}`);
    return {
      id: row.id,
      blockCode: row.blockCode,
      blockName: row.blockName,
      requiredCredits: row.requiredCredits
        ? toWireDecimal(row.requiredCredits)
        : null,
      requiresDirectorApproval: row.requiresDirectorApproval,
      sortOrder: row.sortOrder,
      courseCount: row._count.courses,
    };
  }

  async update(
    id: string,
    dto: UpdateKnowledgeBlockDto,
    actorId: string,
  ): Promise<KnowledgeBlockItemDto> {
    if (
      dto.blockName === null ||
      dto.requiresDirectorApproval === null ||
      dto.sortOrder === null
    ) {
      throw new AppException(COMMON_ERRORS.VALIDATION_FAILED);
    }
    const existing = await this.prisma.knowledgeBlock.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppException(KNOWLEDGE_BLOCK_ERRORS.NOT_FOUND);
    }
    const row = await this.prisma.knowledgeBlock.update({
      where: { id },
      data: {
        ...(dto.blockName !== undefined && { blockName: dto.blockName }),
        ...(dto.requiredCredits !== undefined && {
          requiredCredits:
            dto.requiredCredits !== null
              ? new Prisma.Decimal(dto.requiredCredits)
              : null,
        }),
        ...(dto.requiresDirectorApproval !== undefined && {
          requiresDirectorApproval: dto.requiresDirectorApproval,
        }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      },
      include: { _count: { select: { courses: true } } },
    });
    this.logger.log(`Knowledge block ${row.blockCode} updated by ${actorId}`);
    return {
      id: row.id,
      blockCode: row.blockCode,
      blockName: row.blockName,
      requiredCredits: row.requiredCredits
        ? toWireDecimal(row.requiredCredits)
        : null,
      requiresDirectorApproval: row.requiresDirectorApproval,
      sortOrder: row.sortOrder,
      courseCount: row._count.courses,
    };
  }

  async remove(id: string, actorId: string): Promise<void> {
    const existing = await this.prisma.knowledgeBlock.findUnique({
      where: { id },
      select: { id: true, blockCode: true },
    });
    if (!existing) {
      throw new AppException(KNOWLEDGE_BLOCK_ERRORS.NOT_FOUND);
    }
    await this.prisma.knowledgeBlock.delete({ where: { id } });
    this.logger.log(
      `Knowledge block ${existing.blockCode} deleted by ${actorId}`,
    );
  }

  async listDirectorRoutingCourses(
    blockId?: string,
    q?: string,
  ): Promise<DirectorRoutingCourseDto[]> {
    const where: Prisma.CourseWhereInput = {
      status: { not: CourseStatus.CANCELLED },
      ...(blockId === '__UNASSIGNED__'
        ? { knowledgeBlockId: null }
        : blockId
          ? { knowledgeBlockId: blockId }
          : {}),
      ...(q?.trim()
        ? {
            OR: [
              { courseCode: { contains: q.trim(), mode: 'insensitive' } },
              { courseName: { contains: q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const rows = await this.prisma.course.findMany({
      where,
      orderBy: [{ courseCode: 'asc' }],
      select: {
        id: true,
        courseCode: true,
        courseName: true,
        credits: true,
        knowledgeBlockId: true,
        requiresDirectorApprovalOverride: true,
        knowledgeBlock: {
          select: {
            blockCode: true,
            blockName: true,
            requiresDirectorApproval: true,
          },
        },
        ownerFaculty: { select: { unitName: true } },
      },
    });
    return rows.map((row) => {
      const blockDefault = row.knowledgeBlock?.requiresDirectorApproval ?? true;
      const effective = row.requiresDirectorApprovalOverride ?? blockDefault;
      return {
        id: row.id,
        courseCode: row.courseCode,
        courseName: row.courseName,
        credits: toWireDecimal(row.credits),
        knowledgeBlockId: row.knowledgeBlockId,
        knowledgeBlockCode: row.knowledgeBlock?.blockCode ?? null,
        knowledgeBlockName: row.knowledgeBlock?.blockName ?? null,
        blockDefaultRequiresDirector: blockDefault,
        courseOverride: row.requiresDirectorApprovalOverride,
        effectiveRequiresDirector: effective,
        ownerFacultyName: row.ownerFaculty.unitName,
      };
    });
  }

  async setBlockDirectorApproval(
    blockId: string,
    dto: UpdateBlockDirectorRoutingDto,
    actorId: string,
  ): Promise<KnowledgeBlockItemDto> {
    const existing = await this.prisma.knowledgeBlock.findUnique({
      where: { id: blockId },
      select: { id: true, blockCode: true },
    });
    if (!existing) {
      throw new AppException(KNOWLEDGE_BLOCK_ERRORS.NOT_FOUND);
    }
    const row = await this.prisma.$transaction(async (tx) => {
      if (dto.resetCourseOverrides) {
        await tx.course.updateMany({
          where: { knowledgeBlockId: blockId },
          data: { requiresDirectorApprovalOverride: null },
        });
      }
      return tx.knowledgeBlock.update({
        where: { id: blockId },
        data: { requiresDirectorApproval: dto.requiresDirectorApproval },
        include: { _count: { select: { courses: true } } },
      });
    });
    this.logger.log(
      `Knowledge block ${row.blockCode} directorApproval=${dto.requiresDirectorApproval} by ${actorId}`,
    );
    return {
      id: row.id,
      blockCode: row.blockCode,
      blockName: row.blockName,
      requiredCredits: row.requiredCredits
        ? toWireDecimal(row.requiredCredits)
        : null,
      requiresDirectorApproval: row.requiresDirectorApproval,
      sortOrder: row.sortOrder,
      courseCount: row._count.courses,
    };
  }

  async setCourseDirectorOverride(
    courseId: string,
    dto: UpdateCourseDirectorOverrideDto,
    actorId: string,
  ): Promise<DirectorRoutingCourseDto> {
    if (dto.requiresDirectorApprovalOverride === undefined) {
      throw new AppException(COMMON_ERRORS.VALIDATION_FAILED);
    }
    const existing = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppException(KNOWLEDGE_BLOCK_ERRORS.COURSE_NOT_FOUND);
    }
    const row = await this.prisma.course.update({
      where: { id: courseId },
      data: {
        requiresDirectorApprovalOverride: dto.requiresDirectorApprovalOverride,
      },
      select: {
        id: true,
        courseCode: true,
        courseName: true,
        credits: true,
        knowledgeBlockId: true,
        requiresDirectorApprovalOverride: true,
        knowledgeBlock: {
          select: {
            blockCode: true,
            blockName: true,
            requiresDirectorApproval: true,
          },
        },
        ownerFaculty: { select: { unitName: true } },
      },
    });
    this.logger.log(
      `Course ${row.courseCode} directorApprovalOverride=${dto.requiresDirectorApprovalOverride} by ${actorId}`,
    );
    const blockDefault = row.knowledgeBlock?.requiresDirectorApproval ?? true;
    return {
      id: row.id,
      courseCode: row.courseCode,
      courseName: row.courseName,
      credits: toWireDecimal(row.credits),
      knowledgeBlockId: row.knowledgeBlockId,
      knowledgeBlockCode: row.knowledgeBlock?.blockCode ?? null,
      knowledgeBlockName: row.knowledgeBlock?.blockName ?? null,
      blockDefaultRequiresDirector: blockDefault,
      courseOverride: row.requiresDirectorApprovalOverride,
      effectiveRequiresDirector:
        row.requiresDirectorApprovalOverride ?? blockDefault,
      ownerFacultyName: row.ownerFaculty.unitName,
    };
  }
}
