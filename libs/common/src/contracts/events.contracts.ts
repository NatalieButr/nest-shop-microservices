/**
 * Контракты (payload) событий. Это "публичный API" между сервисами:
 * менять их нужно аккуратно, потому что от них зависят другие сервисы.
 */

export interface UserRegisteredEvent {
  userId: string;
  email: string;
  occurredAt: string; // ISO-строка: Date не переживает сериализацию в JSON
}

export interface OrderItem {
  productId: string;
  quantity: number;
  price: number; // в копейках/центах — деньги никогда не храним во float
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
