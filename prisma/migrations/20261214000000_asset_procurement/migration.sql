CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Supplier_name_key" ON "Supplier"("name");
ALTER TABLE "Asset" ADD COLUMN "supplierId" TEXT,
    ADD COLUMN "purchaseDate" DATE,
    ADD COLUMN "purchasePrice" DECIMAL(18,2),
    ADD COLUMN "warrantyMonths" INTEGER,
    ADD COLUMN "warrantyExpiry" DATE;
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_purchasePrice_nonnegative" CHECK ("purchasePrice" IS NULL OR "purchasePrice" >= 0);
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_warrantyMonths_nonnegative" CHECK ("warrantyMonths" IS NULL OR "warrantyMonths" >= 0);
CREATE INDEX "Asset_supplierId_idx" ON "Asset"("supplierId");
CREATE INDEX "Asset_purchaseDate_idx" ON "Asset"("purchaseDate");
