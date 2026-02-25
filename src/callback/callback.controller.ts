import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CallbackService } from './callback.service';
import { CreateCallbackDto } from './dto/create-callback.dto';

@Controller('callback')
export class CallbackController {
  constructor(private readonly callbackService: CallbackService) {}

  @Post('organization')
  createOrUpdate(@Body() createCallbackDto: CreateCallbackDto) {
    return this.callbackService.upsertOrganizationCallback(createCallbackDto);
  }

  @Get('organization/:organizationId')
  findOne(@Param('organizationId') organizationId: string) {
    return this.callbackService.findByOrganizationId(organizationId);
  }
}
