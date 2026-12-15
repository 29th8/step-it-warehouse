import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildCustomerAssetWhere, customerAssetSelect, getCustomerCompanyId } from "@/lib/customer-assets";

export async function GET(request: Request) {
  const ownerCompanyId = await getCustomerCompanyId();
  if (!ownerCompanyId) return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const rawPage = Number(params.get("page") || 1);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  let where;
  try { where = await buildCustomerAssetWhere(ownerCompanyId, params); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Bộ lọc không hợp lệ." }, { status: 400 }); }
  const [data, total] = await prisma.$transaction([
    prisma.asset.findMany({ where, select: customerAssetSelect, orderBy: [{ serialNumber: "asc" }, { id: "asc" }], skip: (page - 1) * 20, take: 20 }),
    prisma.asset.count({ where }),
  ]);
  return NextResponse.json({ data, total, page, totalPages: Math.max(1, Math.ceil(total / 20)) });
}
