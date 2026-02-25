import { Body, Controller, Post } from '@nestjs/common';
import { WorkerService } from './worker.service';
import { RunWorkerDto } from './dto/create-worker.dto';

@Controller('worker')
export class WorkerController {
  constructor(private readonly workerService: WorkerService) {}

  @Post('run')
  run(@Body() body: RunWorkerDto) {
    return this.workerService.runBatch(body.batchSize ?? 500);
  }
}
