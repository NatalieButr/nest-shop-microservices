import {
  CreateOrderDto,
  EVENTS,
  OrderCreatedEvent,
  OrderStatus,
  OrderView,
  OutboxService,
} from '@app/common';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProductsService } from '../products/products.service';
import { Order } from './order.entity';
import { toOrderView } from './order.mapper';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    private readonly products: ProductsService,
    private readonly outbox: OutboxService,
  ) {}

  async create(userId: string, dto: CreateOrderDto): Promise<OrderView> {
    const productIds = dto.items.map((item) => item.productId);
    const uniqueProductIds = new Set(productIds);

    if (uniqueProductIds.size !== dto.items.length) {
      throw new BadRequestException('Duplicate product id');
    }
    const products = await this.products.findByIds([...uniqueProductIds]);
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

    const order = await this.outbox.transaction(async (tx) => {
      const createdOrder = await tx.manager.save(Order, {
        userId,
        status: OrderStatus.PENDING,
        items: orderItems,
        totalAmount,
      });

      await tx.publish<OrderCreatedEvent>(EVENTS.ORDER_CREATED, {
        orderId: createdOrder.id,
        userId: createdOrder.userId,
        items: orderItems.map(({ productId, quantity, unitPrice }) => ({
          productId,
          quantity,
          unitPrice,
        })),
        totalAmount: createdOrder.totalAmount,
        occurredAt: new Date().toISOString(),
      });
      return createdOrder;
    });

    return toOrderView(order);
  }

  async findAllForUser(userId: string): Promise<OrderView[]> {
    const orders = await this.orders.find({
      where: { userId },
      order: {
        createdAt: 'DESC',
        id: 'DESC',
      },
    });

    return orders.map(toOrderView);
  }

  async findOneForUser(userId: string, orderId: string): Promise<OrderView> {
    const order = await this.orders.findOneBy({ userId, id: orderId });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return toOrderView(order);
  }

  async markPaid(orderId: string): Promise<void> {
    const result = await this.orders.update(
      {
        id: orderId,
        status: OrderStatus.PENDING,
      },
      {
        status: OrderStatus.PAID,
      },
    );

    if (result.affected === 0) {
      this.logger.warn(`markPaid skipped: order ${orderId} is not PENDING or does not exist`);
    }
  }

  async cancel(orderId: string, reason: string): Promise<void> {
    const result = await this.orders.update(
      {
        id: orderId,
        status: OrderStatus.PENDING,
      },
      {
        status: OrderStatus.CANCELLED,
        cancelReason: reason,
      },
    );

    if (result.affected === 0) {
      this.logger.warn(`cancel skipped: order ${orderId} is not PENDING or does not exist`);
    }
  }
}
