import { MigrationInterface, QueryRunner } from 'typeorm';

export class PaymentCancelIntent1797713877824 implements MigrationInterface {
  name = 'PaymentCancelIntent1797713877824';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "payments"
            ADD "cancel_reason" character varying
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_payments_refund_owed" ON "payments" ("created_at")
            WHERE status = 'SUCCEEDED'
                AND cancel_reason IS NOT NULL
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_payments_processing_created_at" ON "payments" ("created_at")
            WHERE status = 'PROCESSING'
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP INDEX "public"."idx_payments_processing_created_at"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_payments_refund_owed"
        `);
    await queryRunner.query(`
            ALTER TABLE "payments" DROP COLUMN "cancel_reason"
        `);
  }
}
