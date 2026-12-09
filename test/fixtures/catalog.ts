import { ProductCategory, ProductView } from '@app/common';

/**
 * The catalog from specs/000-product/spec.md, as the orders data migration must create it.
 * Tests keep their own copy on purpose: a migration never imports app constants (they change, it must not).
 */
export const ICON_PACK: ProductView = {
  id: '10000000-0000-4000-8000-000000000001',
  name: 'Linea Icon Pack',
  category: ProductCategory.LICENSE,
  description: '1,200 line icons in SVG, personal licence',
  price: 499,
};

export const WORKSHOP: ProductView = {
  id: '10000000-0000-4000-8000-000000000007',
  name: 'Architecture Workshop — full day',
  category: ProductCategory.TICKET,
  description: 'In-person workshop, Warsaw',
  price: 100000,
};

export const DESIGN_KIT: ProductView = {
  id: '10000000-0000-4000-8000-000000000008',
  name: 'Design System Kit — team licence',
  category: ProductCategory.LICENSE,
  description: 'Components and tokens, 50 seats, 1 year',
  price: 149900,
};

export const CATALOG: ProductView[] = [
  ICON_PACK,
  {
    id: '10000000-0000-4000-8000-000000000002',
    name: 'Gift Card $25',
    category: ProductCategory.GIFT_CARD,
    description: 'Store credit, delivered by email',
    price: 2500,
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    name: 'Angular from Zero to Signals',
    category: ProductCategory.COURSE,
    description: 'Self-paced video course, 6 hours',
    price: 3900,
  },
  {
    id: '10000000-0000-4000-8000-000000000004',
    name: 'NestJS Microservices in Practice',
    category: ProductCategory.COURSE,
    description: 'Video course with a RabbitMQ project, 9 hours',
    price: 4900,
  },
  {
    id: '10000000-0000-4000-8000-000000000005',
    name: 'Gift Card $100',
    category: ProductCategory.GIFT_CARD,
    description: 'Store credit, delivered by email',
    price: 10000,
  },
  {
    id: '10000000-0000-4000-8000-000000000006',
    name: 'Frontend Live 2027 — online pass',
    category: ProductCategory.TICKET,
    description: 'Two days of talks, recordings included',
    price: 12900,
  },
  WORKSHOP,
  DESIGN_KIT,
];

/** The products the old bootstrap seed (PRODUCT_SEED) put into existing dev databases. */
export const LEGACY_SEED = [
  { id: '11111111-1111-4111-8111-111111111111', name: 'Mechanical keyboard', price: 12900 },
  { id: '22222222-2222-4222-8222-222222222222', name: 'Wireless mouse', price: 4950 },
  { id: '33333333-3333-4333-8333-333333333333', name: 'USB-C hub', price: 3499 },
  { id: '44444444-4444-4444-8444-444444444444', name: '27" monitor', price: 89900 },
];
