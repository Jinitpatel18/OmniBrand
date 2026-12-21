/*
  Warnings:

  - You are about to drop the column `updated_at` on the `memberships` table. All the data in the column will be lost.
  - Made the column `idempotency_key` on table `publish_jobs` required. This step will fail if there are existing NULL values in that column.

*/
-- DropIndex
DROP INDEX "publish_jobs_due_idx";

-- AlterTable
ALTER TABLE "memberships" DROP COLUMN "updated_at";

-- AlterTable
ALTER TABLE "publish_jobs" ALTER COLUMN "idempotency_key" SET NOT NULL,
ALTER COLUMN "idempotency_key" SET DEFAULT gen_random_uuid();

-- CreateTable
CREATE TABLE "brand_seo" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "brand_id" UUID NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "keywords" TEXT,
    "canonical_url" TEXT,
    "meta_robots" TEXT,
    "open_graph_title" TEXT,
    "open_graph_description" TEXT,
    "twitter_card_title" TEXT,
    "twitter_card_description" TEXT,
    "structured_data" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),

    CONSTRAINT "brand_seo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_hreflang" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "brand_id" UUID NOT NULL,
    "locale" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "hreflang" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),

    CONSTRAINT "brand_hreflang_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_geo_targeting" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "brand_id" UUID NOT NULL,
    "country_code" TEXT NOT NULL,
    "region" TEXT,
    "language" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),

    CONSTRAINT "brand_geo_targeting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_keywords" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "brand_id" UUID NOT NULL,
    "keyword" TEXT NOT NULL,
    "target_url" TEXT,
    "search_volume" INTEGER,
    "difficulty" INTEGER,
    "position" INTEGER,
    "last_checked" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),

    CONSTRAINT "brand_keywords_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "brand_seo_brand_id_key" ON "brand_seo"("brand_id");

-- CreateIndex
CREATE UNIQUE INDEX "brand_hreflang_brand_id_locale_key" ON "brand_hreflang"("brand_id", "locale");

-- CreateIndex
CREATE UNIQUE INDEX "brand_geo_targeting_brand_id_country_code_region_key" ON "brand_geo_targeting"("brand_id", "country_code", "region");

-- CreateIndex
CREATE UNIQUE INDEX "brand_keywords_brand_id_keyword_key" ON "brand_keywords"("brand_id", "keyword");

-- AddForeignKey
ALTER TABLE "brand_seo" ADD CONSTRAINT "brand_seo_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "brand_hreflang" ADD CONSTRAINT "brand_hreflang_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "brand_geo_targeting" ADD CONSTRAINT "brand_geo_targeting_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "brand_keywords" ADD CONSTRAINT "brand_keywords_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- RenameIndex
ALTER INDEX "social_accounts_workspace_provider_platform_external_key" RENAME TO "social_accounts_workspace_id_provider_platform_external_acc_key";
