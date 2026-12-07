
export const QUEUES = {
  USERS: 'users_queue',
  ORDERS: 'orders_queue',
  PAYMENTS: 'payments_queue',
  NOTIFICATIONS: 'notifications_queue',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];
