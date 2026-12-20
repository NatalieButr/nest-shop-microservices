import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * PROCESSING: the order is claimed, the charge is in progress (or was interrupted).
 * CANCELLED: the order was cancelled before it was charged; a late order.created must not charge.
 * REFUNDED: charged, then returned because the order was cancelled (saga timeout).
 */
export enum PaymentStatus {
  PROCESSING = 'PROCESSING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  REFUNDED = 'REFUNDED',
}

@Entity('payments')
// PaymentReconcileJob: charges that never finished, and refunds that are still owed.
@Index('idx_payments_processing_created_at', ['createdAt'], { where: `status = 'PROCESSING'` })
@Index('idx_payments_refund_owed', ['createdAt'], {
  where: `status = 'SUCCEEDED' AND cancel_reason IS NOT NULL`,
})
@Check('chk_payments_amount_positive', `"amount" > 0`)
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // One payment per order: the base for idempotent processing in step 6.
  @Index({ unique: true })
  @Column('uuid', { name: 'order_id' })
  orderId: string;

  @Column('uuid', { name: 'user_id' })
  userId: string;

  @Column('integer')
  amount: number; // cents

  @Column({ type: 'enum', enum: PaymentStatus })
  status: PaymentStatus;

  @Column({ name: 'transaction_id', type: 'varchar', nullable: true })
  transactionId: string | null;

  @Column({ name: 'failure_reason', type: 'varchar', nullable: true })
  failureReason: string | null;

  @Column({ name: 'refund_id', type: 'varchar', nullable: true })
  refundId: string | null;

  /** order.cancelled arrived while the charge was PROCESSING: refund it once it succeeds. */
  @Column({ name: 'cancel_reason', type: 'varchar', nullable: true })
  cancelReason: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
