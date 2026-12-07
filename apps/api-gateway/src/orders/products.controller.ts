import { Controller, Get } from '@nestjs/common';
import { OrdersClient } from './orders.client';

@Controller('products')
export class ProductsController {
  constructor(private readonly orders: OrdersClient) {}

  @Get()
  findAll() {
    return this.orders.findProducts();
  }
}
