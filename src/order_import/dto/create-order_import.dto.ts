import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsUUID, MinLength } from 'class-validator';

export class CreateOrderImportDto {
  @ApiProperty({
    description: 'Store sync token returned by register endpoint',
    example: '2c4ffed1-052e-4778-a3e2-a209fcd2f97f',
  })
  @IsUUID()
  @IsNotEmpty()
  syncToken: string;

  @ApiProperty({
    description: 'Marketplace receipt reference',
    example: 'f84c1987',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  receipt: string;
}
