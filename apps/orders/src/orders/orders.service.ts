import {
  CreateOrderDto,
  EventPublisher,
  EVENTS,
  OrderCreatedEvent,
  OrderStatus,
  OrderView,
} from '@app/common';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProductsService } from '../products/products.service';
import { Order } from './order.entity';
import { toOrderView } from './order.mapper';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    private readonly products: ProductsService,
    private readonly events: EventPublisher,
  ) {}

  async create(userId: string, dto: CreateOrderDto): Promise<OrderView> {
    const productIds = dto.items.map((item) => item.productId);
    const uniqueProductIds = new Set(productIds);

    if (uniqueProductIds.size !== dto.items.length) {
      throw new BadRequestException('Duplicate product id');
    }
    const products = await this.products.findByIds([...uniqueProductIds]);

    if (uniqueProductIds.size !== products.length) {
      throw new BadRequestException('Invalid product id');
    }

    const productsById = new Map(products.map((product) => [product.id, product]));

    const orderItems = dto.items.map(({ productId, quantity }) => {
      const product = productsById.get(productId);
      if (!product) {
        throw new BadRequestException(`Unknown product: ${productId}`);
      }
      return { productId, quantity, unitPrice: product.price };
    });

    const totalAmount = orderItems.reduce((acc, cur) => {
      return acc + cur.unitPrice * cur.quantity;
    }, 0);

    const order = await this.orders.save({
      userId,
      status: OrderStatus.PENDING,
      items: orderItems,
      totalAmount,
    });

    await this.events.publish<OrderCreatedEvent>(EVENTS.ORDER_CREATED, {
      orderId: order.id,
      occurredAt: new Date().toISOString(),
      userId: order.userId,
      items: orderItems,
      totalAmount: order.totalAmount,
    });

    return toOrderView(order);
  }

  async findAllForUser(userId: string): Promise<OrderView[]> {
    const orders = await this.orders.findBy({ userId });

    return orders.map(toOrderView);
  }

  async findOneForUser(userId: string, orderId: string): Promise<OrderView> {
    const order = await this.orders.findOneBy({ userId, id: orderId });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return toOrderView(order);
  }
}
