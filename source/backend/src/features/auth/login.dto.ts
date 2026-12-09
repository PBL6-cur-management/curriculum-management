import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { normalizeUsername } from '../../shared/auth/username.js';
import {
  PASSWORD_MAX_LENGTH,
  USERNAME_MAX_LENGTH,
} from '../../shared/password/password-policy.js';

export class LoginDto {
  @ApiProperty()
  @Transform(({ value }) =>
    typeof value === 'string' ? normalizeUsername(value) : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(USERNAME_MAX_LENGTH)
  username: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password: string;

  @ApiPropertyOptional({
    description: 'Vai trò muốn chọn ngay khi đăng nhập (nếu có nhiều vai trò).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  roleCode?: string;
}
