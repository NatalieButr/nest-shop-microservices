import { CreateOrderItemDto } from '../models/create-order-item-dto';
export interface CreateOrderDto {
  items: CreateOrderItemDto[];
}
