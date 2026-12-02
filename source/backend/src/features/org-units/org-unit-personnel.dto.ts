import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { UserStatus } from '../../generated/prisma/client.js';
import { trimString } from '../../shared/dtos/transforms.js';

const ISO_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class OrgUnitLeaderDto {
  @ApiProperty() assignmentId!: string;
  @ApiProperty() userId!: string;
  @ApiProperty() userCode!: string;
  @ApiProperty() fullName!: string;
  @ApiProperty() username!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty() roleCode!: string;
  @ApiProperty() validFrom!: string;
  @ApiProperty({ type: String, nullable: true }) validTo!: string | null;
}

export class OrgUnitMemberDto {
  @ApiProperty() id!: string;
  @ApiProperty() userCode!: string;
  @ApiProperty() fullName!: string;
  @ApiProperty() username!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ enum: UserStatus }) status!: UserStatus;
  @ApiProperty() isLeader!: boolean;
  @ApiProperty({ type: String, nullable: true })
  leaderAssignmentId!: string | null;
}

export class OrgUnitPersonnelDto {
  @ApiProperty() unitId!: string;
  @ApiProperty() leaderRoleCode!: string;
  @ApiProperty({ type: [OrgUnitLeaderDto] }) leaders!: OrgUnitLeaderDto[];
  @ApiProperty({ type: [OrgUnitMemberDto] }) members!: OrgUnitMemberDto[];
}

export class AddOrgUnitMemberDto {
  @ApiPropertyOptional({
    description: 'Attach an existing user account to this unit',
  })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiPropertyOptional({
    description: 'Quick-create a new lecturer directly into this unit',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsEmail()
  @MaxLength(254)
  email?: string;
}

export class AddedOrgUnitMemberDto {
  @ApiProperty({ type: OrgUnitMemberDto }) member!: OrgUnitMemberDto;
  @ApiPropertyOptional({ type: String, nullable: true })
  temporaryPassword?: string | null;
}

export class UpdateOrgUnitMemberDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  fullName?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  )
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;
}

export class AppointOrgUnitLeaderDto {
  @ApiProperty()
  @IsString()
  userId!: string;

  @ApiPropertyOptional({ example: '2026-12-02' })
  @IsOptional()
  @Matches(ISO_DAY_PATTERN)
  validFrom?: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2028-12-02' })
  @IsOptional()
  @Matches(ISO_DAY_PATTERN)
  validTo?: string | null;
}

export class UpdateOrgUnitLeaderDto {
  @ApiPropertyOptional({ example: '2026-12-02' })
  @IsOptional()
  @Matches(ISO_DAY_PATTERN)
  validFrom?: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2028-12-02' })
  @IsOptional()
  @Matches(ISO_DAY_PATTERN)
  validTo?: string | null;
}
