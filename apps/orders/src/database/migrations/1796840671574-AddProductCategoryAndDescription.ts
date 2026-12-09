import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Generated, then edited: plain `ADD ... NOT NULL` fails on a table that already has rows (old dev seed).
 * Existing rows get placeholder values through a temporary DEFAULT, which is dropped right away
 * (the entity has none). ReplaceCatalog then replaces those rows with the real catalog.
 */
export class AddProductCategoryAndDescription1796840671574 implements MigrationInterface {
  name = 'AddProductCategoryAndDescription1796840671574';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TYPE "public"."product_category" AS ENUM('GIFT_CARD', 'COURSE', 'LICENSE', 'TICKET')
        `);
    await queryRunner.query(`
            ALTER TABLE "products"
            ADD "category" "public"."product_category" NOT NULL DEFAULT 'LICENSE',
            ADD "description" text NOT NULL DEFAULT ''
        `);
    await queryRunner.query(`
            ALTER TABLE "products"
            ALTER COLUMN "category" DROP DEFAULT,
            ALTER COLUMN "description" DROP DEFAULT
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "products" DROP COLUMN "description"
        `);
    await queryRunner.query(`
            ALTER TABLE "products" DROP COLUMN "category"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."product_category"
        `);
  }
}
