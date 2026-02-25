import { Module } from '@nestjs/common';
import { WorkerService } from './worker.service';
import { WorkerController } from './worker.controller';
import { SyncStatusModule } from '../sync_status/sync_status.module';
import { MarketplaceModule } from '../common/marketplace.module';

@Module({
  imports: [SyncStatusModule, MarketplaceModule],
  controllers: [WorkerController],
  providers: [WorkerService],
})
export class WorkerModule {}
