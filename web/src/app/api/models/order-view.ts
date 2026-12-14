import { OrderItemView } from '../models/order-item-view';
import { OrderStatus } from '../models/order-status';
export interface OrderView {
  /**
   * Set when the order is CANCELLED (e.g. the payment was declined).
   */
  cancelReason: string | null;
  createdAt: string;
  id: string;
  items: OrderItemView[];

  /**
   * PENDING until the payment result arrives (asynchronously), then PAID or CANCELLED.
   */
  status: OrderStatus;

  /**
   * In cents.
   */
  totalAmount: number;
  userId: string;
}
