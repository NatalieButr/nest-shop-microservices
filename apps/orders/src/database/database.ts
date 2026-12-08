import { OutboxMessage, ServiceDatabase } from '@app/common';
import { Product } from '../products/product.entity';
import { Order, OrderItemEntity } from '../orders/order.entity';
import { Init1796672564670 } from './migrations/1796672564670-Init';
import { MakeOrderItemOrderRequired1796730985020 } from './migrations/1796730985020-MakeOrderItemOrderRequired';

/** Add new entities and every new migration class here (see CLAUDE.md, "Migrations"). */
export const ORDERS_DATABASE: ServiceDatabase = {
  nameEnv: 'ORDERS_DB',
  defaultName: 'orders_db',
  entities: [Product, Order, OrderItemEntity, OutboxMessage],
  migrations: [Init1796672564670, MakeOrderItemOrderRequired1796730985020],
};
