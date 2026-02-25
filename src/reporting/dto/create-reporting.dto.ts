import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class ReportingQueryDto {
  @ApiPropertyOptional({
    description: 'Organization UUID filter',
  })
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @ApiPropertyOptional({
    description: 'Start date inclusive (UTC)',
    example: '2026-02-01',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    description: 'End date inclusive (UTC)',
    example: '2026-02-21',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}
