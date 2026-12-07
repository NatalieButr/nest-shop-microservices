import { OrderView } from '@app/common';
import { Order } from './order.entity';

export function toOrderView(order: Order): OrderView {
  return {
    id: order.id,
    userId: order.userId,
    status: order.status,
    items: order.items.map(({ productId, quantity, unitPrice }) => ({
      productId,
      quantity,
      unitPrice,
    })),
    totalAmount: order.totalAmount,
    cancelReason: order.cancelReason ?? null,
    createdAt: order.createdAt,
  };
}
