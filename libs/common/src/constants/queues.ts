/**
 * Имена очередей RabbitMQ.
 * У каждого сервиса-потребителя своя очередь — так сообщения не "воруют" друг у друга
 * разные сервисы, и каждый получает свою копию нужных событий.
 */
export const QUEUES = {
  USERS: 'users_queue',
  ORDERS: 'orders_queue',
  PAYMENTS: 'payments_queue',
  NOTIFICATIONS: 'notifications_queue',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];
