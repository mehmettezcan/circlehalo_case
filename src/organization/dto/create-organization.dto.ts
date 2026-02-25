import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class CreateOrganizationDto {
  @ApiProperty({
    description: 'Organization name',
    example: 'Acme Commerce',
  })
  @IsString()
  @MinLength(2)
  @IsNotEmpty()
  name: string;
}
