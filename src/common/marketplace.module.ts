import { Module } from '@nestjs/common';
import { MockMarketplaceService } from './mock-marketplace.service';

@Module({
  providers: [MockMarketplaceService],
  exports: [MockMarketplaceService],
})
export class MarketplaceModule {}
