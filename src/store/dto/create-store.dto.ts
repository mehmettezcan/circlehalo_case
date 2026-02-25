import { ApiProperty } from '@nestjs/swagger';
import { MarketplaceEnum } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsString, IsUUID, Length } from 'class-validator';

export class CreateStoreDto {
  @ApiProperty({
    description: 'ID of the organization the store belongs to',
    example: '5a8034d1-cdcf-4f3f-9f0d-c77d11f2f766',
  })
  @IsUUID()
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @ApiProperty({
    description: 'Marketplace of the store (etsy, shopify, amazon)',
    example: 'etsy',
    enum: MarketplaceEnum,
  })
  @IsNotEmpty()
  @IsEnum(MarketplaceEnum)
  marketplace: MarketplaceEnum;

  @ApiProperty({
    description: 'External ID of the store in the marketplace',
    example: 'store_67890',
  })
  @IsString()
  @IsNotEmpty()
  externalStoreId: string;

  @ApiProperty({
    description: 'Store name',
    example: 'My Etsy Store',
  })
  @IsString()
  @IsNotEmpty()
  storeName: string;

  @ApiProperty({
    description: 'Marketplace OAuth access token',
    example: 'abc123def456',
  })
  @IsNotEmpty()
  @IsString()
  accessToken: string;

  @ApiProperty({
    description: 'Store currency in ISO-4217',
    example: 'USD',
  })
  @IsNotEmpty()
  @IsString()
  @Length(3, 3)
  currency: string;
}
