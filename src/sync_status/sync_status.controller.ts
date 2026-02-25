import { Controller, Get, Query } from '@nestjs/common';
import { SyncStatusService } from './sync_status.service';
import { SyncStatusQueryDto } from './dto/create-sync_status.dto';

@Controller('sync-status')
export class SyncStatusController {
  constructor(private readonly syncStatusService: SyncStatusService) {}

  @Get()
  findByToken(@Query() query: SyncStatusQueryDto) {
    return this.syncStatusService.getBySyncToken(query.syncToken);
  }
}
