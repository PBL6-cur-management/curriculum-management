import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  ValidateIf,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import {
  CREDITS_MESSAGE,
  CREDITS_PATTERN,
} from '../../shared/decimal/decimal.js';
import {
  emptyToNull,
  emptyToNullUpperCase,
  trimString,
} from '../../shared/dtos/transforms.js';

export class KnowledgeBlockItemDto {
  @ApiProperty() id!: string;
  @ApiProperty() blockCode!: string;
  @ApiProperty() blockName!: string;
  @ApiProperty({ type: String, nullable: true })
  requiredCredits!: string | null;
  @ApiProperty() requiresDirectorApproval!: boolean;
  @ApiProperty() sortOrder!: number;
  @ApiProperty() courseCount!: number;
}

export class CreateKnowledgeBlockDto {
  @ApiProperty({ maxLength: 32 })
  @Transform(emptyToNullUpperCase)
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  blockCode!: string;

  @ApiProperty({ maxLength: 200 })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  blockName!: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @Matches(CREDITS_PATTERN, { message: CREDITS_MESSAGE })
  requiredCredits?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  requiresDirectorApproval?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateKnowledgeBlockDto {
  @ApiPropertyOptional({ maxLength: 200 })
  @Transform(trimString)
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  blockName?: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @Matches(CREDITS_PATTERN, { message: CREDITS_MESSAGE })
  requiredCredits?: string | null;

  @ApiPropertyOptional()
  @ValidateIf((_dto, value) => value !== undefined)
  @IsBoolean()
  requiresDirectorApproval?: boolean;

  @ApiPropertyOptional()
  @ValidateIf((_dto, value) => value !== undefined)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class DirectorRoutingCourseDto {
  @ApiProperty() id!: string;
  @ApiProperty() courseCode!: string;
  @ApiProperty() courseName!: string;
  @ApiProperty() credits!: string;
  @ApiProperty({ type: String, nullable: true })
  knowledgeBlockId!: string | null;
  @ApiProperty({ type: String, nullable: true })
  knowledgeBlockCode!: string | null;
  @ApiProperty({ type: String, nullable: true })
  knowledgeBlockName!: string | null;
  @ApiProperty() blockDefaultRequiresDirector!: boolean;
  @ApiProperty({ type: Boolean, nullable: true })
  courseOverride!: boolean | null;
  @ApiProperty() effectiveRequiresDirector!: boolean;
  @ApiProperty() ownerFacultyName!: string;
}

export class UpdateBlockDirectorRoutingDto {
  @ApiProperty()
  @IsBoolean()
  requiresDirectorApproval!: boolean;

  @ApiPropertyOptional({
    default: false,
    description:
      'Đặt lại ngoại lệ riêng của các học phần trong khối về mặc định của khối.',
  })
  @IsOptional()
  @IsBoolean()
  resetCourseOverrides?: boolean;
}

export class UpdateCourseDirectorOverrideDto {
  @ApiProperty({
    type: Boolean,
    nullable: true,
    description:
      'true = bắt buộc qua GĐ CTĐT, false = bỏ qua GĐ CTĐT, null = theo cấu hình của khối kiến thức.',
  })
  @ValidateIf((_dto, value) => value !== null)
  @IsBoolean()
  requiresDirectorApprovalOverride!: boolean | null;
}
