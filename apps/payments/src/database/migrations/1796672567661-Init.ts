import { MigrationInterface, QueryRunner } from 'typeorm';

export class Init1796672567661 implements MigrationInterface {
  name = 'Init1796672567661';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // uuid_generate_v4() comes from this extension.
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await queryRunner.query(`
            CREATE TABLE "outbox" (
                "id" uuid NOT NULL,
                "event_name" character varying(100) NOT NULL,
                "payload" jsonb NOT NULL,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "published_at" TIMESTAMP WITH TIME ZONE,
                "attempts" integer NOT NULL DEFAULT '0',
                "last_error" character varying(500),
                CONSTRAINT "PK_340ab539f309f03bdaa14aa7649" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_outbox_unpublished" ON "outbox" ("created_at")
            WHERE published_at IS NULL
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."payments_status_enum" AS ENUM('SUCCEEDED', 'FAILED')
        `);
    await queryRunner.query(`
            CREATE TABLE "payments" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "order_id" uuid NOT NULL,
                "user_id" uuid NOT NULL,
                "amount" integer NOT NULL,
                "status" "public"."payments_status_enum" NOT NULL,
                "transaction_id" character varying,
                "failure_reason" character varying,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_b2f7b823a21562eeca20e72b00" ON "payments" ("order_id")
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP INDEX "public"."IDX_b2f7b823a21562eeca20e72b00"
        `);
    await queryRunner.query(`
            DROP TABLE "payments"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."payments_status_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_outbox_unpublished"
        `);
    await queryRunner.query(`
            DROP TABLE "outbox"
        `);
  }
}
