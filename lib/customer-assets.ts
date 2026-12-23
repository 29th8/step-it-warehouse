import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { parseDateOnly } from "@/lib/procurement";

export async function getCustomerCompanyId() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { role: true, isActive: true, ownerCompanyId: true } });
  return user?.isActive && user.role === "CUSTOMER" ? user.ownerCompanyId : null;
}

export const customerAssetSelect = {
  serialNumber: true, status: true, rackUnit: true,
  supplier: { select: { name: true } }, purchaseDate: true, warrantyMonths: true, warrantyExpiry: true,
  product: { select: { name: true, modelNumber: true, vendor: true, attributes: true, productCategory: { select: { name: true } } } },
  warehouse: { select: { name: true } },
  rack: { select: { name: true } },
  shelfBin: { select: { name: true, shelf: { select: { name: true } } } },
} as const;

export async function buildCustomerAssetWhere(ownerCompanyId: string, params: URLSearchParams): Promise<Prisma.AssetWhereInput> {
  const search = (params.get("search") || "").trim().slice(0, 100);
  const category = params.get("category") || "";
  const warehouse = params.get("warehouse") || "";
  const status = params.get("status") || "";
  const supplierId = params.get("supplierId") || "";
  const purchaseDateFrom = params.get("purchaseDateFrom") || "";
  const purchaseDateTo = params.get("purchaseDateTo") || "";
  const allowedStatuses = ["IN_STOCK", "INSTALLED", "DEPLOYED", "RENTED", "HANDED_OVER", "MAINTENANCE", "FAULTY", "DISPOSED", "RESERVED"] as const;
  const where: Prisma.AssetWhereInput = { ownerCompanyId, deletedAt: null, ...(search ? { OR: [{ serialNumber: { contains: search, mode: "insensitive" } }, { product: { name: { contains: search, mode: "insensitive" } } }, { product: { modelNumber: { contains: search, mode: "insensitive" } } }] } : {}), ...(category ? { product: { productCategory: { name: category } } } : {}), ...(warehouse ? { warehouse: { name: warehouse } } : {}), ...(allowedStatuses.includes(status as typeof allowedStatuses[number]) ? { status: status as typeof allowedStatuses[number] } : {}) };
  if (supplierId) where.supplierId = supplierId;
  const from = purchaseDateFrom ? parseDateOnly(purchaseDateFrom) : null;
  const to = purchaseDateTo ? parseDateOnly(purchaseDateTo) : null;
  if (from && to && from > to) throw new Error("Khoảng ngày mua không hợp lệ.");
  if (from || to) where.purchaseDate = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
  if (category) {
    const defs = await prisma.productAttributeDefinition.findMany({ where: { category: { name: category, products: { some: { assets: { some: { ownerCompanyId, deletedAt: null } } } } }, isActive: true }, select: { key: true, inputType: true } });
    const filters: Prisma.ProductWhereInput[] = [];
    for (const def of defs) {
      const value = params.get(`attr_${def.key}`)?.trim();
      if (!value || value.length > 100) continue;
      if (def.inputType === "TEXT" && def.key !== "speed") filters.push({ attributes: { path: [def.key], string_contains: value } });
      else {
        const alternatives: Prisma.ProductWhereInput[] = [{ attributes: { path: [def.key], equals: value } }];
        if (Number.isFinite(Number(value))) alternatives.push({ attributes: { path: [def.key], equals: Number(value) } });
        if (value === "true" || value === "false") alternatives.push({ attributes: { path: [def.key], equals: value === "true" } });
        filters.push({ OR: alternatives });
      }
    }
    if (filters.length) where.product = { productCategory: { name: category }, AND: filters };
  }
  return where;
}
