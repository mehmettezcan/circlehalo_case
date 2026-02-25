import { Controller, Get, Query } from '@nestjs/common';
import { ReportingService } from './reporting.service';
import { ReportingQueryDto } from './dto/create-reporting.dto';

@Controller('reporting')
export class ReportingController {
  constructor(private readonly reportingService: ReportingService) {}

  @Get()
  findAll(@Query() query: ReportingQueryDto) {
    return this.reportingService.findAll(query);
  }
}
