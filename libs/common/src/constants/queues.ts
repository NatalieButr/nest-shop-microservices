export const QUEUES = {
  USERS: 'users_queue',
  ORDERS: 'orders_queue',
  PAYMENTS: 'payments_queue',
  NOTIFICATIONS: 'notifications_queue',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

/** Topic-exchange binding pattern per consuming queue: which events each service receives. */
export const QUEUE_BINDINGS = {
  [QUEUES.ORDERS]: 'payment.*',
  [QUEUES.PAYMENTS]: 'order.*',
  [QUEUES.NOTIFICATIONS]: '#',
} as const;

export type ConsumerQueue = keyof typeof QUEUE_BINDINGS;
