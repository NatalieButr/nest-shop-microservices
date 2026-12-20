export const EVENTS = {
  USER_REGISTERED: 'user.registered',
  ORDER_CREATED: 'order.created',
  ORDER_CANCELLED: 'order.cancelled',
  ORDER_PAID: 'order.paid',
  PAYMENT_SUCCEEDED: 'payment.succeeded',
  PAYMENT_FAILED: 'payment.failed',
  PAYMENT_REFUNDED: 'payment.refunded',
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

export const EVENTS_EXCHANGE = 'events';
