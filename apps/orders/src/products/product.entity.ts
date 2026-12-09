import { ProductCategory } from '@app/common';
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** Reference data: rows come from migrations (ReplaceCatalog), not from the app. */
@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: ProductCategory, enumName: 'product_category' })
  category: ProductCategory;

  @Column('text')
  description: string;

  @Column('integer')
  price: number; // cents
}
