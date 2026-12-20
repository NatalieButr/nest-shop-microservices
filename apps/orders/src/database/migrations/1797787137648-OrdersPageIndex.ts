import { MigrationInterface, QueryRunner } from 'typeorm';

export class OrdersPageIndex1797787137648 implements MigrationInterface {
  name = 'OrdersPageIndex1797787137648';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP INDEX "public"."IDX_a922b820eeef29ac1c6800e826"
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_orders_user_created_at_id" ON "orders" ("user_id", "created_at", "id")
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP INDEX "public"."idx_orders_user_created_at_id"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_a922b820eeef29ac1c6800e826" ON "orders" ("user_id")
        `);
  }
}
