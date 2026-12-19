import { MigrationInterface, QueryRunner } from 'typeorm';

export class IndexPendingOrders1797707117876 implements MigrationInterface {
  name = 'IndexPendingOrders1797707117876';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE INDEX "idx_orders_pending_created_at" ON "orders" ("created_at")
            WHERE status = 'PENDING'
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP INDEX "public"."idx_orders_pending_created_at"
        `);
  }
}
