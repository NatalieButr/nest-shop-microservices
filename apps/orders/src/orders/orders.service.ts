import {
  CreateOrderDto,
  ListOrdersQuery,
  ORDERS_PAGE_SIZE,
  EVENTS,
  OrderCancelledEvent,
  OrderCreatedEvent,
  OrderPaidEvent,
  OrderPage,
  OrderStatus,
  OrderView,
  OutboxService,
} from '@app/common';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Repository } from 'typeorm';
import { ProductsService } from '../products/products.service';
import { Order } from './order.entity';
import { toOrderView } from './order.mapper';

/** cancelReason of an order whose payment never answered (saga timeout). */
export const PAYMENT_TIMEOUT_REASON = 'Payment timed out';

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

  /**
   * One page of the user's orders, newest first (ties broken by id, so the order is stable).
   * Keyset pagination: the cursor is the last order of the previous page, and the next page starts
   * strictly after its (created_at, id). Unlike OFFSET it stays fast deep into the list and doesn't
   * skip or repeat rows when new orders arrive meanwhile. The comparison runs in SQL against the
   * cursor row, so created_at keeps its microseconds (a JS Date has only milliseconds).
   */
  async findAllForUser(userId: string, query: ListOrdersQuery = {}): Promise<OrderPage> {
    const limit = query.limit ?? ORDERS_PAGE_SIZE;

    const page = this.orders
      .createQueryBuilder('o')
      .select('o.id', 'id')
      .where('o.user_id = :userId', { userId })
      .orderBy('o.created_at', 'DESC')
      .addOrderBy('o.id', 'DESC')
      // One extra row tells whether there is a next page.
      .limit(limit + 1);
    if (query.cursor) {
      // Someone else's (or an unknown) cursor matches no row: the comparison is NULL, the page empty.
      page.andWhere(
        '(o.created_at, o.id) < (SELECT c.created_at, c.id FROM orders c WHERE c.id = :cursor AND c.user_id = :userId)',
        { cursor: query.cursor },
      );
    }
    const ids = (await page.getRawMany<{ id: string }>()).map((row) => row.id);
    const pageIds = ids.slice(0, limit);

    // Items in a second query: LIMIT on a join with order_items would count item rows, not orders.
    const orders = pageIds.length
      ? await this.orders.find({
          where: { id: In(pageIds) },
          order: { createdAt: 'DESC', id: 'DESC' },
        })
      : [];

    return {
      items: orders.map(toOrderView),
      nextCursor: ids.length > limit ? pageIds[pageIds.length - 1] : null,
    };
  }

  async findOneForUser(userId: string, orderId: string): Promise<OrderView> {
    const order = await this.orders.findOneBy({ userId, id: orderId });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return toOrderView(order);
  }

  /**
   * PENDING → PAID and order.paid in one transaction. Conditional: a duplicate event or an order
   * cancelled meanwhile (saga timeout) changes nothing and publishes nothing.
   */
  async markPaid(orderId: string, paymentId: string): Promise<void> {
    const paid = await this.outbox.transaction(async (tx) => {
      const result = await tx.manager.update(
        Order,
        { id: orderId, status: OrderStatus.PENDING },
        { status: OrderStatus.PAID },
      );
      if (result.affected !== 1) return false;

      const order = await tx.manager.findOneBy(Order, { id: orderId });
      if (!order) throw new Error(`Order ${orderId} vanished inside its own transaction`);
      await tx.publish<OrderPaidEvent>(EVENTS.ORDER_PAID, {
        orderId,
        userId: order.userId,
        totalAmount: order.totalAmount,
        paymentId,
        occurredAt: new Date().toISOString(),
      });
      return true;
    });

    if (!paid) {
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

  /**
   * Saga timeout: cancels at most `limit` PENDING orders created before `cutoff`, oldest first,
   * with PAYMENT_TIMEOUT_REASON, and stores order.cancelled for each one in the same transaction.
   * An order paid in the meantime is left alone.
   * @returns how many orders were cancelled.
   */
  async cancelExpired(cutoff: Date, limit: number): Promise<number> {
    const expired = await this.orders.find({
      where: { status: OrderStatus.PENDING, createdAt: LessThan(cutoff) },
      order: { createdAt: 'ASC', id: 'ASC' },
      take: limit,
    });

    let cancelled = 0;
    // One transaction per order: a failing event store rolls back only its own cancel.
    for (const order of expired) {
      const done = await this.outbox.transaction(async (tx) => {
        // Conditional, like markPaid: if payment.succeeded won the race, nothing changes here.
        const result = await tx.manager.update(
          Order,
          { id: order.id, status: OrderStatus.PENDING },
          { status: OrderStatus.CANCELLED, cancelReason: PAYMENT_TIMEOUT_REASON },
        );
        if (result.affected !== 1) return false;

        await tx.publish<OrderCancelledEvent>(EVENTS.ORDER_CANCELLED, {
          orderId: order.id,
          userId: order.userId,
          totalAmount: order.totalAmount,
          reason: PAYMENT_TIMEOUT_REASON,
          occurredAt: new Date().toISOString(),
        });
        return true;
      });
      if (done) cancelled++;
    }
    return cancelled;
  }
}
