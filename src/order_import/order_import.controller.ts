import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { OrderImportService } from './order_import.service';
import { CreateOrderImportDto } from './dto/create-order_import.dto';
import { GetOrderImportDto } from './dto/get-order-import.dto';

@Controller('order-import')
export class OrderImportController {
  constructor(private readonly orderImportService: OrderImportService) {}

  @Get()
  find(@Query() query: GetOrderImportDto) {
    return this.orderImportService.find(query);
  }

  @Post()
  create(@Body() createOrderImportDto: CreateOrderImportDto) {
    return this.orderImportService.create(createOrderImportDto);
  }
}
