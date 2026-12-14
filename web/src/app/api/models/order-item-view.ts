export interface OrderItemView {
  productId: string;
  quantity: number;

  /**
   * Price per unit at the moment of ordering, in cents.
   */
  unitPrice: number;
}
