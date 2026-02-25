import { Controller, Get, Query } from '@nestjs/common';
import { EventService } from './event.service';

@Controller('event')
export class EventController {
  constructor(private readonly eventService: EventService) {}

  @Get()
  findAll(@Query('limit') limit?: string) {
    const parsedLimit = Number.parseInt(limit ?? '100', 10);
    return this.eventService.findAll(
      Number.isNaN(parsedLimit) ? 100 : Math.min(parsedLimit, 500),
    );
  }
}
