import { OrderView } from '../models/order-view';
export interface OrderPage {
  items: OrderView[];

  /**
   * Pass as `cursor` to get the next page; null on the last page.
   */
  nextCursor: string | null;
}
