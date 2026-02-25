import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

export class SyncStatusQueryDto {
  @ApiProperty({
    description: 'Store sync token',
    example: '2c4ffed1-052e-4778-a3e2-a209fcd2f97f',
  })
  @IsUUID()
  @IsNotEmpty()
  syncToken: string;
}
