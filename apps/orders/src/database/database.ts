import { OutboxMessage, ServiceDatabase } from '@app/common';
import { Product } from '../products/product.entity';
import { Order, OrderItemEntity } from '../orders/order.entity';
import { Init1796672564670 } from './migrations/1796672564670-Init';
import { MakeOrderItemOrderRequired1796730985020 } from './migrations/1796730985020-MakeOrderItemOrderRequired';
import { AddProductCategoryAndDescription1796840671574 } from './migrations/1796840671574-AddProductCategoryAndDescription';
import { ReplaceCatalog1796840700000 } from './migrations/1796840700000-ReplaceCatalog';
import { OrderOutboxBySeq1797627247466 } from './migrations/1797627247466-OrderOutboxBySeq';
import { IndexPendingOrders1797707117876 } from './migrations/1797707117876-IndexPendingOrders';
import { OutboxCorrelationId1797784352506 } from './migrations/1797784352506-OutboxCorrelationId';
import { MoneyChecks1797786883262 } from './migrations/1797786883262-MoneyChecks';
import { OrdersPageIndex1797787137648 } from './migrations/1797787137648-OrdersPageIndex';

/** Add new entities and every new migration class here (see CLAUDE.md, "Migrations"). */
export const ORDERS_DATABASE: ServiceDatabase = {
  nameEnv: 'ORDERS_DB',
  defaultName: 'orders_db',
  entities: [Product, Order, OrderItemEntity, OutboxMessage],
  migrations: [
    Init1796672564670,
    MakeOrderItemOrderRequired1796730985020,
    AddProductCategoryAndDescription1796840671574,
    ReplaceCatalog1796840700000,
    OrderOutboxBySeq1797627247466,
    IndexPendingOrders1797707117876,
    OutboxCorrelationId1797784352506,
    MoneyChecks1797786883262,
    OrdersPageIndex1797787137648,
  ],
};
