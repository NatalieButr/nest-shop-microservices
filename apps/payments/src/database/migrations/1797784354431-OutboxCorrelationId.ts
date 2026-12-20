import { MigrationInterface, QueryRunner } from 'typeorm';

export class OutboxCorrelationId1797784354431 implements MigrationInterface {
  name = 'OutboxCorrelationId1797784354431';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "outbox"
            ADD "correlation_id" character varying(64)
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "outbox" DROP COLUMN "correlation_id"
        `);
  }
}
