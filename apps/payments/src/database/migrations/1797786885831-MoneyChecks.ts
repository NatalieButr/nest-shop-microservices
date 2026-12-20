import { MigrationInterface, QueryRunner } from 'typeorm';

export class MoneyChecks1797786885831 implements MigrationInterface {
  name = 'MoneyChecks1797786885831';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "payments"
            ADD CONSTRAINT "chk_payments_amount_positive" CHECK ("amount" > 0)
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "payments" DROP CONSTRAINT "chk_payments_amount_positive"
        `);
  }
}
