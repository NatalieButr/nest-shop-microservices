import { OrderStatus } from '@app/common';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('orders')
// Saga timeout looks up old PENDING orders; paid and cancelled ones are most of the table.
@Index('idx_orders_pending_created_at', ['createdAt'], { where: `status = 'PENDING'` })
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // No FK: users live in another service's database.
  @Index()
  @Column('uuid', { name: 'user_id' })
  userId: string;

  @Column({ type: 'enum', enum: OrderStatus, default: OrderStatus.PENDING })
  status: OrderStatus;

  @Column({ name: 'cancel_reason', type: 'varchar', nullable: true })
  cancelReason: string | null;

  @Column('integer', { name: 'total_amount' })
  totalAmount: number; // cents

  @OneToMany(() => OrderItemEntity, (item) => item.order, { cascade: true, eager: true })
  items: OrderItemEntity[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('order_items')
export class OrderItemEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Order, (order) => order.items, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @Column('uuid', { name: 'product_id' })
  productId: string;

  @Column('integer')
  quantity: number;

  // Price snapshot at order time: later catalog changes must not change old orders.
  @Column('integer', { name: 'unit_price' })
  unitPrice: number; // cents
}
