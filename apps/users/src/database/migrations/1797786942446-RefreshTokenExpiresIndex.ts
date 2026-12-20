import { MigrationInterface, QueryRunner } from 'typeorm';

export class RefreshTokenExpiresIndex1797786942446 implements MigrationInterface {
  name = 'RefreshTokenExpiresIndex1797786942446';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE INDEX "idx_refresh_tokens_expires_at" ON "refresh_tokens" ("expires_at")
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP INDEX "public"."idx_refresh_tokens_expires_at"
        `);
  }
}
