import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsUrl, IsUUID } from 'class-validator';

export class CreateCallbackDto {
  @ApiProperty({
    example: '5a8034d1-cdcf-4f3f-9f0d-c77d11f2f766',
    description: 'Organization UUID',
  })
  @IsUUID()
  organizationId: string;

  @ApiProperty({
    example: 'https://thirdparty.example.com/hooks/sync',
    description: 'Callback endpoint URL for sync events',
  })
  @IsUrl({ require_tld: false })
  callbackUrl: string;

  @ApiProperty({
    required: false,
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
