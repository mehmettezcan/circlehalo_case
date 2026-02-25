import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class GetOrderImportDto {
  @ApiPropertyOptional({
    description: 'Store sync token',
    example: '4f2f7a57-012f-4251-bb9a-8e95f99f3ba1',
  })
  @IsOptional()
  @IsUUID()
  syncToken: string;

  @ApiPropertyOptional({
    description: 'Optional receipt filter',
    example: 'abc12345',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  receipt?: string;
}
