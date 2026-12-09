import { MigrationInterface, QueryRunner } from 'typeorm';

// Data is written out here on purpose: a migration must never change, app constants may.
const CATALOG = [
  [
    '10000000-0000-4000-8000-000000000001',
    'Linea Icon Pack',
    'LICENSE',
    '1,200 line icons in SVG, personal licence',
    499,
  ],
  [
    '10000000-0000-4000-8000-000000000002',
    'Gift Card $25',
    'GIFT_CARD',
    'Store credit, delivered by email',
    2500,
  ],
  [
    '10000000-0000-4000-8000-000000000003',
    'Angular from Zero to Signals',
    'COURSE',
    'Self-paced video course, 6 hours',
    3900,
  ],
  [
    '10000000-0000-4000-8000-000000000004',
    'NestJS Microservices in Practice',
    'COURSE',
    'Video course with a RabbitMQ project, 9 hours',
    4900,
  ],
  [
    '10000000-0000-4000-8000-000000000005',
    'Gift Card $100',
    'GIFT_CARD',
    'Store credit, delivered by email',
    10000,
  ],
  [
    '10000000-0000-4000-8000-000000000006',
    'Frontend Live 2027 — online pass',
    'TICKET',
    'Two days of talks, recordings included',
    12900,
  ],
  [
    '10000000-0000-4000-8000-000000000007',
    'Architecture Workshop — full day',
    'TICKET',
    'In-person workshop, Warsaw',
    100000,
  ],
  [
    '10000000-0000-4000-8000-000000000008',
    'Design System Kit — team licence',
    'LICENSE',
    'Components and tokens, 50 seats, 1 year',
    149900,
  ],
] as const;

/**
 * The catalog is reference data owned by migrations (specs/000-product, "Catalog").
 * Old orders keep working: order_items has no FK to products and stores unitPrice as a snapshot.
 */
export class ReplaceCatalog1796840700000 implements MigrationInterface {
  name = 'ReplaceCatalog1796840700000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "products"`);
    for (const [id, name, category, description, price] of CATALOG) {
      await queryRunner.query(
        `INSERT INTO "products" ("id", "name", "category", "description", "price") VALUES ($1, $2, $3, $4, $5)`,
        [id, name, category, description, price],
      );
    }
  }

  /**
   * Back to what migrations alone produce before this one: an empty table (the old products
   * came from app code, not from a migration). Old orders are unaffected, see above.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "products"`);
  }
}
