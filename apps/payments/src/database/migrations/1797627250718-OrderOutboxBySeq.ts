import { MigrationInterface, QueryRunner } from 'typeorm';

export class OrderOutboxBySeq1797627250718 implements MigrationInterface {
  name = 'OrderOutboxBySeq1797627250718';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP INDEX "public"."idx_outbox_unpublished"
        `);
    await queryRunner.query(`
            ALTER TABLE "outbox"
            ADD "seq" BIGSERIAL NOT NULL
        `);
    // Rows already in the table got seq in physical order: renumber them by created_at,
    // so events still waiting to be published keep their order.
    await queryRunner.query(`
            UPDATE "outbox" o
            SET "seq" = n.rn
            FROM (SELECT id, row_number() OVER (ORDER BY created_at, seq) AS rn FROM "outbox") n
            WHERE o.id = n.id
        `);
    await queryRunner.query(`
            SELECT setval(pg_get_serial_sequence('outbox', 'seq'), COALESCE(MAX("seq"), 0) + 1, false)
            FROM "outbox"
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_outbox_unpublished" ON "outbox" ("seq")
            WHERE published_at IS NULL
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP INDEX "public"."idx_outbox_unpublished"
        `);
    await queryRunner.query(`
            ALTER TABLE "outbox" DROP COLUMN "seq"
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_outbox_unpublished" ON "outbox" ("created_at")
            WHERE (published_at IS NULL)
        `);
  }
}
