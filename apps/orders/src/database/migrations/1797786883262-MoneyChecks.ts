import { MigrationInterface, QueryRunner } from 'typeorm';

export class MoneyChecks1797786883262 implements MigrationInterface {
  name = 'MoneyChecks1797786883262';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "products"
            ADD CONSTRAINT "chk_products_price_positive" CHECK ("price" > 0)
        `);
    await queryRunner.query(`
            ALTER TABLE "orders"
            ADD CONSTRAINT "chk_orders_total_amount_positive" CHECK ("total_amount" > 0)
        `);
    await queryRunner.query(`
            ALTER TABLE "order_items"
            ADD CONSTRAINT "chk_order_items_unit_price_positive" CHECK ("unit_price" > 0)
        `);
    await queryRunner.query(`
            ALTER TABLE "order_items"
            ADD CONSTRAINT "chk_order_items_quantity_positive" CHECK ("quantity" > 0)
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "order_items" DROP CONSTRAINT "chk_order_items_quantity_positive"
        `);
    await queryRunner.query(`
            ALTER TABLE "order_items" DROP CONSTRAINT "chk_order_items_unit_price_positive"
        `);
    await queryRunner.query(`
            ALTER TABLE "orders" DROP CONSTRAINT "chk_orders_total_amount_positive"
        `);
    await queryRunner.query(`
            ALTER TABLE "products" DROP CONSTRAINT "chk_products_price_positive"
        `);
  }
}
