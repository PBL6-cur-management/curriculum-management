import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SelectActiveRoleDto {
  @ApiProperty({ description: 'Mã vai trò muốn kích hoạt (vd: R1, R3, R4, R5).' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  roleCode: string;
}
