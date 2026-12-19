import { MigrationInterface, QueryRunner } from 'typeorm';

export class RefundsAndPaymentClaim1797708016254 implements MigrationInterface {
  name = 'RefundsAndPaymentClaim1797708016254';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "payments"
            ADD "refund_id" character varying
        `);
    await queryRunner.query(`
            ALTER TYPE "public"."payments_status_enum"
            RENAME TO "payments_status_enum_old"
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."payments_status_enum" AS ENUM(
                'PROCESSING',
                'SUCCEEDED',
                'FAILED',
                'CANCELLED',
                'REFUNDED'
            )
        `);
    await queryRunner.query(`
            ALTER TABLE "payments"
            ALTER COLUMN "status" TYPE "public"."payments_status_enum" USING "status"::"text"::"public"."payments_status_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."payments_status_enum_old"
        `);
  }

  // Fails while payments with the new statuses exist: the old enum can't hold them.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TYPE "public"."payments_status_enum_old" AS ENUM('SUCCEEDED', 'FAILED')
        `);
    await queryRunner.query(`
            ALTER TABLE "payments"
            ALTER COLUMN "status" TYPE "public"."payments_status_enum_old" USING "status"::"text"::"public"."payments_status_enum_old"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."payments_status_enum"
        `);
    await queryRunner.query(`
            ALTER TYPE "public"."payments_status_enum_old"
            RENAME TO "payments_status_enum"
        `);
    await queryRunner.query(`
            ALTER TABLE "payments" DROP COLUMN "refund_id"
        `);
  }
}
