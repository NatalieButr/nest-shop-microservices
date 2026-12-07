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
