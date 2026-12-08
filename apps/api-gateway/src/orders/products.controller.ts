import { ProductView } from '@app/common';
import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OrdersClient } from './orders.client';

@ApiTags('products')
@Controller('products')
export class ProductsController {
  constructor(private readonly orders: OrdersClient) {}

  /** The product catalog (public). */
  @Get()
  findAll(): Promise<ProductView[]> {
    return this.orders.findProducts();
  }
}
