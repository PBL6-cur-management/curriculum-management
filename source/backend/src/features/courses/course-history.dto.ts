import { ApiProperty } from '@nestjs/swagger';
import {
  ChangeRequestStatus,
  ChangeRequestType,
  SyllabusStatus,
} from '../../generated/prisma/client.js';

export class CourseHistoryRevisionDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: Number, nullable: true }) revisionNumber!: number | null;
  @ApiProperty({ enum: SyllabusStatus, enumName: 'SyllabusStatus' })
  status!: SyllabusStatus;
  @ApiProperty({ description: 'Chỉ bản PUBLISHED đang có hiệu lực' })
  isActive!: boolean;
  @ApiProperty({ type: String, nullable: true })
  effectiveSemesterCode!: string | null;
  @ApiProperty({ type: String, nullable: true })
  documentNumber!: string | null;
  @ApiProperty({ type: String, nullable: true })
  approvedDate!: string | null;
  @ApiProperty({ type: String, nullable: true })
  publishedAt!: string | null;
  @ApiProperty({ type: String, nullable: true })
  originRequestId!: string | null;
  @ApiProperty({ type: String, nullable: true })
  originRequestCode!: string | null;
  @ApiProperty({ type: String, nullable: true })
  originRequestTitle!: string | null;
}

export class CourseHistoryRequestDto {
  @ApiProperty() id!: string;
  @ApiProperty() requestCode!: string;
  @ApiProperty({ enum: ChangeRequestType, enumName: 'ChangeRequestType' })
  requestType!: ChangeRequestType;
  @ApiProperty() title!: string;
  @ApiProperty() reason!: string;
  @ApiProperty({ enum: ChangeRequestStatus, enumName: 'ChangeRequestStatus' })
  status!: ChangeRequestStatus;
  @ApiProperty() createdByName!: string;
  @ApiProperty({ type: String, nullable: true })
  documentNumber!: string | null;
  @ApiProperty({ type: String, nullable: true })
  approvedDate!: string | null;
  @ApiProperty({ type: String, nullable: true })
  effectiveSemesterCode!: string | null;
  @ApiProperty() itemCount!: number;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
}

export class CourseHistoryDto {
  @ApiProperty() courseId!: string;
  @ApiProperty() courseCode!: string;
  @ApiProperty() courseName!: string;
  @ApiProperty({ type: [CourseHistoryRevisionDto] })
  revisions!: CourseHistoryRevisionDto[];
  @ApiProperty({ type: [CourseHistoryRequestDto] })
  changeRequests!: CourseHistoryRequestDto[];
}
