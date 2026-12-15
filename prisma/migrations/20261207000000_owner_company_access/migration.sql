ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'CUSTOMER';

CREATE TABLE "OwnerCompany" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  CONSTRAINT "OwnerCompany_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OwnerCompany_name_key" ON "OwnerCompany"("name");

ALTER TABLE "Asset" ADD COLUMN "ownerCompanyId" TEXT;
ALTER TABLE "User" ADD COLUMN "ownerCompanyId" TEXT;

INSERT INTO "OwnerCompany" ("id", "name")
SELECT 'legacy_' || md5("owner"), "owner"
FROM "Asset"
WHERE "owner" IS NOT NULL AND btrim("owner") <> ''
GROUP BY "owner";

UPDATE "Asset" a SET "ownerCompanyId" = c."id"
FROM "OwnerCompany" c WHERE a."owner" = c."name";

ALTER TABLE "Asset" ADD CONSTRAINT "Asset_ownerCompanyId_fkey" FOREIGN KEY ("ownerCompanyId") REFERENCES "OwnerCompany"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "User" ADD CONSTRAINT "User_ownerCompanyId_fkey" FOREIGN KEY ("ownerCompanyId") REFERENCES "OwnerCompany"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Asset_ownerCompanyId_idx" ON "Asset"("ownerCompanyId");
