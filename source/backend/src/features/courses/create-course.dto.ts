import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { CourseType } from '../../generated/prisma/client.js';
import {
  CREDITS_MESSAGE,
  CREDITS_PATTERN,
} from '../../shared/decimal/decimal.js';
import {
  emptyToNull,
  emptyToNullUpperCase,
  trimString,
} from '../../shared/dtos/transforms.js';

import { COURSE_FIELD_LIMITS } from '../../shared/courses/course-field-limits.js';
export { COURSE_FIELD_LIMITS } from '../../shared/courses/course-field-limits.js';

export class CreateCourseDto {
  @ApiPropertyOptional({
    maxLength: COURSE_FIELD_LIMITS.CODE_MAX,
    nullable: true,
    type: String,
    description:
      'Để trống để hệ thống tự sinh mã học phần 7 chữ số theo khoa phụ trách (vd: 102xxxx).',
  })
  @Transform(emptyToNullUpperCase)
  @IsOptional()
  @IsString()
  @Length(1, COURSE_FIELD_LIMITS.CODE_MAX)
  courseCode?: string | null;

  @ApiProperty({ maxLength: COURSE_FIELD_LIMITS.NAME_MAX })
  @Transform(trimString)
  @IsString()
  @Length(1, COURSE_FIELD_LIMITS.NAME_MAX)
  courseName!: string;

  @ApiPropertyOptional({
    maxLength: COURSE_FIELD_LIMITS.NAME_MAX,
    nullable: true,
    type: String,
  })
  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @MaxLength(COURSE_FIELD_LIMITS.NAME_MAX)
  englishName?: string | null;

  @ApiProperty({ example: '2.5', pattern: CREDITS_PATTERN.source })
  @IsString()
  @Matches(CREDITS_PATTERN, { message: CREDITS_MESSAGE })
  credits!: string;

  @ApiProperty({ enum: CourseType, enumName: 'CourseType' })
  @IsEnum(CourseType)
  courseType!: CourseType;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  ownerFacultyId!: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsString()
  ownerGroupId?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    description: 'Ký hiệu học phần (Mục 2 ĐCCT).',
  })
  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @MaxLength(50)
  courseSymbol?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    description: 'ID Khối kiến thức thuộc danh mục động (Mục 8 ĐCCT).',
  })
  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  knowledgeBlockId?: string | null;

  @ApiPropertyOptional({
    default: false,
    description: 'Đánh dấu học phần cốt lõi dùng để tính điểm đạt PLO/CLO.',
  })
  @ValidateIf((_dto, value) => value !== undefined)
  @IsBoolean()
  isCore?: boolean;
}
