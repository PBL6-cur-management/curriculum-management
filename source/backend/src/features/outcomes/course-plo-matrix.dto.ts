import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';
import type { Prisma } from '../../generated/prisma/client.js';
import { toWireDecimal } from '../../shared/decimal/decimal.js';
import {
  EditAccessDto,
  OutcomeVersionDto,
  PloHeaderDto,
} from './outcome-version.dto.js';

// (0, 1] with at most two decimals: 0.01 ... 0.99, 1, 1.0, 1.00.
export const WEIGHT_PATTERN = /^(?:0\.(?:0[1-9]|[1-9]\d?)|1(?:\.00?)?)$/;
export const WEIGHT_MESSAGE =
  'Trọng số phải lớn hơn 0, không quá 1 và có tối đa hai chữ số thập phân.';

export const CONTRIBUTION_LEVELS = ['I', 'T', 'U', 'IT', 'IU', 'TU', 'ITU'] as const;
export type ContributionLevel = (typeof CONTRIBUTION_LEVELS)[number];

export class SetPloWeightDto {
  @ApiPropertyOptional({
    example: '1',
    default: '1',
    description: 'Mặc định 1 khi tích chọn checkbox trên ma trận Học phần–PLO.',
  })
  @IsOptional()
  @IsString()
  @Matches(WEIGHT_PATTERN, { message: WEIGHT_MESSAGE })
  weight?: string;

  @ApiPropertyOptional({
    enum: CONTRIBUTION_LEVELS,
    nullable: true,
    description: 'Mức đóng góp I / T / U theo mẫu ĐCCT 2026.',
  })
  @IsOptional()
  @IsIn(CONTRIBUTION_LEVELS)
  contributionLevel?: ContributionLevel | null;
}

export class CoursePloCellDto {
  @ApiProperty() ploId!: string;
  @ApiProperty({ example: '1' }) weight!: string;
  @ApiProperty({ type: String, nullable: true })
  contributionLevel!: string | null;
  @ApiProperty({ description: 'CLO links that go with the cell if cleared' })
  cloLinkCount!: number;
}

export class CoursePloCourseDto {
  @ApiProperty() id!: string;
  @ApiProperty() courseCode!: string;
  @ApiProperty() courseName!: string;
  @ApiProperty({ example: '3' }) credits!: string;
}

export class CoursePloRowDto {
  @ApiProperty() itemId!: string;
  @ApiProperty({ type: String, nullable: true }) trackCode!: string | null;
  @ApiProperty() plannedSemester!: number;
  @ApiProperty({ type: CoursePloCourseDto }) course!: CoursePloCourseDto;
  @ApiProperty({ type: [CoursePloCellDto], description: 'Mapped PLOs only' })
  cells!: CoursePloCellDto[];
}

export class CoursePloMatrixDto extends EditAccessDto {
  @ApiProperty({ type: OutcomeVersionDto }) version!: OutcomeVersionDto;
  @ApiProperty({ type: [PloHeaderDto] }) plos!: PloHeaderDto[];
  @ApiProperty({ type: [CoursePloRowDto] }) rows!: CoursePloRowDto[];
}

export function toCellDto(
  cell: {
    ploId: string;
    weight: Prisma.Decimal;
    contributionLevel?: string | null;
  },
  cloLinkCount: number,
): CoursePloCellDto {
  return {
    ploId: cell.ploId,
    weight: toWireDecimal(cell.weight),
    contributionLevel: cell.contributionLevel ?? null,
    cloLinkCount,
  };
}
