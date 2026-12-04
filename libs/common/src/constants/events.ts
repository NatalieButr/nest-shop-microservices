/**
 * Имена событий (routing patterns).
 * Формат "<сущность>.<что_произошло>" в прошедшем времени:
 * событие — это факт, который уже случился, а не команда.
 */
export const EVENTS = {
  USER_REGISTERED: 'user.registered',
  ORDER_CREATED: 'order.created',
  PAYMENT_SUCCEEDED: 'payment.succeeded',
  PAYMENT_FAILED: 'payment.failed',
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];
