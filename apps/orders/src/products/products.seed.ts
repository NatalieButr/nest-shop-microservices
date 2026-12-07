import { Product } from './product.entity';

// Fixed ids so README examples and manual tests keep working across restarts.
export const PRODUCT_SEED: Product[] = [
  { id: '11111111-1111-4111-8111-111111111111', name: 'Mechanical keyboard', price: 12900 },
  { id: '22222222-2222-4222-8222-222222222222', name: 'Wireless mouse', price: 4950 },
  { id: '33333333-3333-4333-8333-333333333333', name: 'USB-C hub', price: 3499 },
  { id: '44444444-4444-4444-8444-444444444444', name: '27" monitor', price: 89900 },
];
