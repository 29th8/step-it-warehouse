CREATE TABLE "Shelf" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    CONSTRAINT "Shelf_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ShelfBin" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shelfId" TEXT NOT NULL,
    CONSTRAINT "ShelfBin_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Asset" ADD COLUMN "shelfBinId" TEXT,
    ADD COLUMN "previousShelfBinId" TEXT;

CREATE UNIQUE INDEX "Shelf_warehouseId_name_key" ON "Shelf"("warehouseId", "name");
CREATE UNIQUE INDEX "ShelfBin_shelfId_name_key" ON "ShelfBin"("shelfId", "name");
CREATE INDEX "Asset_shelfBinId_idx" ON "Asset"("shelfBinId");

ALTER TABLE "Shelf" ADD CONSTRAINT "Shelf_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ShelfBin" ADD CONSTRAINT "ShelfBin_shelfId_fkey" FOREIGN KEY ("shelfId") REFERENCES "Shelf"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_shelfBinId_fkey" FOREIGN KEY ("shelfBinId") REFERENCES "ShelfBin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_previousShelfBinId_fkey" FOREIGN KEY ("previousShelfBinId") REFERENCES "ShelfBin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_one_location_check" CHECK ("shelfBinId" IS NULL OR "rackId" IS NULL);
