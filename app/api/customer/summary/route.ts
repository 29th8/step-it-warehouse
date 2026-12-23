import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomerCompanyId } from "@/lib/customer-assets";

export async function GET() {
  const ownerCompanyId = await getCustomerCompanyId();
  if (!ownerCompanyId) return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  const assets = await prisma.asset.findMany({ where: { ownerCompanyId, deletedAt: null }, select: { status: true, createdAt: true, supplier: { select: { id: true, name: true } }, warehouse: { select: { name: true } }, product: { select: { attributes: true, productCategory: { select: { id: true, name: true, code: true } } } } } });
  const categories: Record<string, number> = {};
  const statuses: Record<string, number> = {};
  const warehouses = new Set<string>();
  for (const asset of assets) { const name = asset.product.productCategory.name; categories[name] = (categories[name] || 0) + 1; statuses[asset.status] = (statuses[asset.status] || 0) + 1; warehouses.add(asset.warehouse.name); }
  const categoryIds = [...new Set(assets.map(asset => asset.product.productCategory.id))];
  const definitions = await prisma.productAttributeDefinition.findMany({ where: { categoryId: { in: categoryIds }, isActive: true }, orderBy: [{ sortOrder: "asc" }, { label: "asc" }], select: { id: true, categoryId: true, key: true, label: true, inputType: true } });
  const categoryDetails = [...new Map(assets.map(a => [a.product.productCategory.id, a.product.productCategory])).values()].map(category => ({ ...category, definitions: definitions.filter(def => def.categoryId === category.id).map(def => {
    const values = new Set<string>();
    for (const asset of assets) { if (asset.product.productCategory.id !== category.id) continue; const attrs = asset.product.attributes; if (!attrs || typeof attrs !== "object" || Array.isArray(attrs)) continue; const value = attrs[def.key]; if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") values.add(String(value)); }
    return { ...def, values: [...values].sort((a, b) => a.localeCompare(b, "vi", { numeric: true })) };
  }) }));
  const trend = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() - (6 - index));
    const next = new Date(date); next.setDate(next.getDate() + 1);
    return { date: `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}`, count: assets.filter(asset => asset.createdAt >= date && asset.createdAt < next).length };
  });
  const suppliers = [...new Map(assets.flatMap(asset => asset.supplier ? [[asset.supplier.id, asset.supplier] as const] : [])).values()].sort((a, b) => a.name.localeCompare(b.name, "vi"));
  return NextResponse.json({ total: assets.length, categories, categoryDetails, statuses, warehouses: [...warehouses].sort(), suppliers, trend });
}
