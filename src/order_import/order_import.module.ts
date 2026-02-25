import { Module } from '@nestjs/common';
import { OrderImportService } from './order_import.service';
import { OrderImportController } from './order_import.controller';
import { SyncStatusModule } from '../sync_status/sync_status.module';
import { MarketplaceModule } from '../common/marketplace.module';

@Module({
  imports: [SyncStatusModule, MarketplaceModule],
  controllers: [OrderImportController],
  providers: [OrderImportService],
})
export class OrderImportModule {}
