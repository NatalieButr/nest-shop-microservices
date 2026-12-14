import { ProductCategory } from '../models/product-category';
export interface ProductView {
  category: ProductCategory;

  /**
   * One line shown on the product card.
   */
  description: string;
  id: string;
  name: string;

  /**
   * In cents.
   */
  price: number;
}
