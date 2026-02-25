import { ApiProperty } from '@nestjs/swagger';
import { MarketplaceEnum } from '@prisma/client';
import { IsEnum } from 'class-validator';
import { IsString, MinLength } from 'class-validator';

export class VerifyReceiptDto {
  @ApiProperty({ example: 'abc12345' })
  @IsString()
  @MinLength(1)
  receipt: string;

  @ApiProperty({ example: 'USD' })
  @IsString()
  currency: string;
}

export class VerifyGoogleReceiptDto extends VerifyReceiptDto {
  @ApiProperty({ enum: [MarketplaceEnum.shopify, MarketplaceEnum.amazon] })
  @IsEnum(MarketplaceEnum)
  marketplace: MarketplaceEnum;
}
