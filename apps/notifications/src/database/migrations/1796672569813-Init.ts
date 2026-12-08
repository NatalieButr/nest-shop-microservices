import { MigrationInterface, QueryRunner } from 'typeorm';

export class Init1796672569813 implements MigrationInterface {
  name = 'Init1796672569813';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "processed_events" (
                "event_id" character varying(64) NOT NULL,
                "processed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_585a690352092645ee665d70ac2" PRIMARY KEY ("event_id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "user_contacts" (
                "user_id" uuid NOT NULL,
                "email" character varying NOT NULL,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_a81491e712124db8d5423803ecb" PRIMARY KEY ("user_id")
            )
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP TABLE "user_contacts"
        `);
    await queryRunner.query(`
            DROP TABLE "processed_events"
        `);
  }
}
