import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { OrgUnitRefDto } from '../../shared/dtos/ref.dto.js';

export class CourseLecturerCandidateDto {
  @ApiProperty() id!: string;
  @ApiProperty() userCode!: string;
  @ApiProperty() fullName!: string;
  @ApiProperty() username!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: OrgUnitRefDto, nullable: true })
  orgUnit!: OrgUnitRefDto | null;
}

export class CourseLecturerDto {
  @ApiProperty() id!: string;
  @ApiProperty() courseId!: string;
  @ApiProperty() lecturerId!: string;
  @ApiProperty() userCode!: string;
  @ApiProperty() fullName!: string;
  @ApiProperty() username!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: OrgUnitRefDto, nullable: true })
  orgUnit!: OrgUnitRefDto | null;
  @ApiProperty() isPrimary!: boolean;
}

export class AddCourseLecturerDto {
  @ApiProperty({ description: 'ID tài khoản giảng viên.' })
  @IsString()
  @IsNotEmpty()
  lecturerId!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class UpdateCourseLecturerDto {
  @ApiProperty({ description: 'Đặt làm giảng viên phụ trách chính.' })
  @IsBoolean()
  isPrimary!: boolean;
}

export const COURSE_LECTURER_SELECT = {
  id: true,
  courseId: true,
  lecturerId: true,
  isPrimary: true,
  lecturer: {
    select: {
      id: true,
      userCode: true,
      fullName: true,
      username: true,
      email: true,
      orgUnit: { select: { id: true, unitCode: true, unitName: true } },
    },
  },
} as const;

export function toCourseLecturerDto(
  row: {
    id: string;
    courseId: string;
    lecturerId: string;
    isPrimary: boolean;
    lecturer: {
      userCode: string;
      fullName: string;
      username: string;
      email: string | null;
      orgUnit: OrgUnitRefDto | null;
    };
  },
  publicDemo = false,
): CourseLecturerDto {
  return {
    id: row.id,
    courseId: row.courseId,
    lecturerId: row.lecturerId,
    userCode: row.lecturer.userCode,
    fullName: row.lecturer.fullName,
    username: publicDemo ? row.lecturer.userCode : row.lecturer.username,
    email: publicDemo ? null : row.lecturer.email,
    orgUnit: row.lecturer.orgUnit,
    isPrimary: row.isPrimary,
  };
}
