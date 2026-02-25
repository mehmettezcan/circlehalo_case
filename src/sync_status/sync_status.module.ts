import { Module } from '@nestjs/common';
import { SyncStatusService } from './sync_status.service';
import { SyncStatusController } from './sync_status.controller';
import { EventModule } from '../event/event.module';
import { CallbackModule } from '../callback/callback.module';

@Module({
  imports: [EventModule, CallbackModule],
  controllers: [SyncStatusController],
  providers: [SyncStatusService],
  exports: [SyncStatusService],
})
export class SyncStatusModule {}
