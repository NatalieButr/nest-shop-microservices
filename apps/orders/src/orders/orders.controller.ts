import { CreateOrderDto, ListOrdersQuery, OrderPage, OrderView } from '@app/common';
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { UserId } from '../auth/user-id.decorator';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  create(@UserId() userId: string, @Body() dto: CreateOrderDto): Promise<OrderView> {
    return this.ordersService.create(userId, dto);
  }

  @Get()
  findAll(@UserId() userId: string, @Query() query: ListOrdersQuery): Promise<OrderPage> {
    return this.ordersService.findAllForUser(userId, query);
  }

  @Get(':id')
  findOne(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string): Promise<OrderView> {
    return this.ordersService.findOneForUser(userId, id);
  }
}
