import { OrderStatus } from '@app/common';
import {
  Check,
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
// GET /orders: a user's orders by (created_at, id), the keyset pagination order.
@Index('idx_orders_user_created_at_id', ['userId', 'createdAt', 'id'])
// Last line of defence for money: the DTO validates input, the database refuses nonsense from bugs.
@Check('chk_orders_total_amount_positive', `"total_amount" > 0`)
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // No FK: users live in another service's database.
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
@Check('chk_order_items_quantity_positive', `"quantity" > 0`)
@Check('chk_order_items_unit_price_positive', `"unit_price" > 0`)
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
