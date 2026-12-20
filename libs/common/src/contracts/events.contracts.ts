/**
 * Event payloads are the public API between services: change them with care.
 * Dates are ISO strings (Date does not survive JSON), money is in integer minor units (cents).
 */

export interface UserRegisteredEvent {
  userId: string;
  email: string;
  occurredAt: string;
}

export interface OrderItem {
  productId: string;
  quantity: number;
  unitPrice: number;
}

export interface OrderCreatedEvent {
  orderId: string;
  userId: string;
  items: OrderItem[];
  totalAmount: number;
  occurredAt: string;
}

/**
 * The order was cancelled by orders-service itself, e.g. the payment did not answer in time
 * (saga timeout). Not sent for payment.failed: that cancel is already known to everyone.
 */
export interface OrderCancelledEvent {
  orderId: string;
  userId: string;
  totalAmount: number;
  reason: string;
  occurredAt: string;
}

/**
 * The order moved PENDING → PAID (orders, conditional update). Not published for an order that was
 * already cancelled when its payment arrived: that payment is refunded instead.
 */
export interface OrderPaidEvent {
  orderId: string;
  userId: string;
  totalAmount: number;
  paymentId: string;
  occurredAt: string;
}

export interface PaymentSucceededEvent {
  paymentId: string;
  orderId: string;
  userId: string;
  amount: number;
  occurredAt: string;
}

export interface PaymentFailedEvent {
  orderId: string;
  userId: string;
  reason: string;
  occurredAt: string;
}

/** A succeeded payment was returned to the customer, e.g. its order was cancelled by the saga timeout. */
export interface PaymentRefundedEvent {
  paymentId: string;
  orderId: string;
  userId: string;
  amount: number;
  reason: string;
  occurredAt: string;
}
