import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches } from 'class-validator';
import { emptyToNullUpperCase } from '../../shared/dtos/transforms.js';

export const SUBJECT_GROUP_FIELD_LIMITS = {
  CODE_MAX: 32,
  NAME_MAX: 200,
} as const;
export const GROUP_CODE_PATTERN = /^[A-Z0-9_]+$/;

export class CreateSubjectGroupDto {
  @ApiPropertyOptional({
    maxLength: SUBJECT_GROUP_FIELD_LIMITS.CODE_MAX,
    nullable: true,
    type: String,
    description:
      'Để trống để hệ thống tự sinh mã nhóm chuyên môn theo khoa và tên nhóm.',
  })
  @Transform(emptyToNullUpperCase)
  @IsOptional()
  @IsString()
  @Length(1, SUBJECT_GROUP_FIELD_LIMITS.CODE_MAX)
  @Matches(GROUP_CODE_PATTERN)
  groupCode?: string | null;

  @ApiProperty({ maxLength: SUBJECT_GROUP_FIELD_LIMITS.NAME_MAX })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, SUBJECT_GROUP_FIELD_LIMITS.NAME_MAX)
  groupName!: string;

  @ApiProperty()
  @IsString()
  facultyId!: string;
}
