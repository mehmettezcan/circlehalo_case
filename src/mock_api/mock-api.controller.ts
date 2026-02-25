import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { MarketplaceEnum } from '@prisma/client';
import {
  VerifyGoogleReceiptDto,
  VerifyReceiptDto,
} from './dto/verify-receipt.dto';
import { MockApiService } from './mock-api.service';

@Controller('mock')
export class MockApiController {
  constructor(private readonly mockApiService: MockApiService) {}

  @Post('ios/receipt/verify')
  @HttpCode(HttpStatus.OK)
  verifyIos(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: VerifyReceiptDto,
  ) {
    this.mockApiService.verifyIosAuth(authorization);
    const result = this.mockApiService.verifyReceipt(
      MarketplaceEnum.etsy,
      body.receipt,
      body.currency.toUpperCase(),
    );
    if (result.error === 'rate_limited') {
      throw new HttpException(result, HttpStatus.TOO_MANY_REQUESTS);
    }
    return result;
  }

  @Post('google/receipt/verify')
  @HttpCode(HttpStatus.OK)
  verifyGoogle(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: VerifyGoogleReceiptDto,
  ) {
    this.mockApiService.verifyGoogleAuth(authorization);
    if (
      body.marketplace !== MarketplaceEnum.shopify &&
      body.marketplace !== MarketplaceEnum.amazon
    ) {
      throw new BadRequestException(
        'marketplace must be shopify or amazon for google mock',
      );
    }
    const marketplace = body.marketplace;
    const result = this.mockApiService.verifyReceipt(
      marketplace,
      body.receipt,
      body.currency.toUpperCase(),
    );
    if (result.error === 'rate_limited') {
      throw new HttpException(result, HttpStatus.TOO_MANY_REQUESTS);
    }
    return result;
  }
}
