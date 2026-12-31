-- CreateEnum
CREATE TYPE "DirectoryStatus" AS ENUM ('published', 'review', 'hidden');

-- CreateTable
CREATE TABLE "directory_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(40) NOT NULL,
    "group" VARCHAR(20) NOT NULL,
    "module" VARCHAR(30),
    "name_en" VARCHAR(80) NOT NULL,
    "name_hi" VARCHAR(80) NOT NULL,
    "icon" VARCHAR(16) NOT NULL,
    "keywords" TEXT NOT NULL DEFAULT '',
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "directory_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "directory_listings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "city_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "address" VARCHAR(250),
    "area_en" VARCHAR(60),
    "area_hi" VARCHAR(60),
    "pincode" CHAR(6),
    "phone" VARCHAR(15),
    "website" VARCHAR(300),
    "lat" DECIMAL(9,6) NOT NULL,
    "lng" DECIMAL(9,6) NOT NULL,
    "status" "DirectoryStatus" NOT NULL DEFAULT 'published',
    "confidence" DECIMAL(3,2) NOT NULL,
    "source" VARCHAR(30) NOT NULL,
    "source_id" VARCHAR(120) NOT NULL,
    "provider" VARCHAR(40) NOT NULL,
    "license" VARCHAR(40) NOT NULL,
    "source_updated_at" DATE,
    "search_text" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "directory_listings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "directory_categories_slug_key" ON "directory_categories"("slug");

-- CreateIndex
CREATE INDEX "directory_listings_city_id_status_category_id_idx" ON "directory_listings"("city_id", "status", "category_id");

-- CreateIndex
CREATE INDEX "directory_listings_search_text_idx" ON "directory_listings" USING GIN ("search_text" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "directory_listings_source_source_id_key" ON "directory_listings"("source", "source_id");

-- AddForeignKey
ALTER TABLE "directory_listings" ADD CONSTRAINT "directory_listings_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "directory_listings" ADD CONSTRAINT "directory_listings_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "directory_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

