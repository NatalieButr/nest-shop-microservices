/**
 * PENDING until the payment result arrives (asynchronously), then PAID or CANCELLED.
 */
export enum OrderStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  CANCELLED = 'CANCELLED',
}
