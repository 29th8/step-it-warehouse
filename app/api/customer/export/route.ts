import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildCustomerAssetWhere, customerAssetSelect, getCustomerCompanyId } from "@/lib/customer-assets";
import { CUSTOMER_EXPORT_COLUMNS, type CustomerExportColumn } from "@/lib/customer-export-columns";

export async function GET(request: Request) {
  const ownerCompanyId = await getCustomerCompanyId();
  if (!ownerCompanyId) return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const requested = params.get("columns");
  const available = new Map(CUSTOMER_EXPORT_COLUMNS.map(column => [column.key, column]));
  const columns = requested === null ? CUSTOMER_EXPORT_COLUMNS.map(column => column.key) : [...new Set(requested.split(","))].filter((key): key is CustomerExportColumn => available.has(key as CustomerExportColumn));
  if (!columns.length) return NextResponse.json({ error: "Vui lòng chọn ít nhất một cột hợp lệ." }, { status: 400 });
  const scope = params.get("scope");
  let where;
  try { where = await buildCustomerAssetWhere(ownerCompanyId, scope === "all" || scope === "custom" ? new URLSearchParams() : params); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Bộ lọc không hợp lệ." }, { status: 400 }); }
  if (scope === "custom") {
    const categories = params.getAll("categories");
    const validStatuses = ["IN_STOCK", "INSTALLED", "DEPLOYED", "RENTED", "HANDED_OVER", "MAINTENANCE", "FAULTY", "DISPOSED", "RESERVED"] as const;
    const rawStatuses = params.getAll("statuses");
    if (categories.length > 100 || categories.some(value => !value || value.length > 100) || rawStatuses.length > 9 || rawStatuses.some(value => !validStatuses.includes(value as typeof validStatuses[number]))) return NextResponse.json({ error: "Điều kiện xuất không hợp lệ." }, { status: 400 });
    const statuses = rawStatuses as typeof validStatuses[number][];
    if (categories.length) where.product = { productCategory: { name: { in: categories } } };
    if (statuses.length) where.status = { in: statuses };
  }
  const assets = await prisma.asset.findMany({ where, select: customerAssetSelect, orderBy: { serialNumber: "asc" } });
  if (!assets.length) return NextResponse.json({ error: "Không có thiết bị phù hợp để xuất." }, { status: 404 });
  const workbook = new ExcelJS.Workbook();
  const labels: Record<string, string> = { IN_STOCK: "Trong kho", INSTALLED: "Đã lắp", DEPLOYED: "Đang sử dụng", RENTED: "Đang thuê", HANDED_OVER: "Đã bàn giao", MAINTENANCE: "Bảo trì", FAULTY: "Hỏng", DISPOSED: "Thanh lý", RESERVED: "Đã giữ" };
  const used = new Set<string>();
  const sheets = new Map<string, ExcelJS.Worksheet>();
  for (const a of assets) {
    const category = a.product.productCategory.name || "Chưa phân loại";
    let sheet = sheets.get(category);
    if (!sheet) {
      const base = category.replace(/[\\/*?:\[\]]/g, " ").replace(/^'+|'+$/g, "").trim().slice(0, 31) || "Danh mục";
      let name = base; let suffix = 1;
      while (used.has(name.toLocaleLowerCase("en"))) { const tail = ` (${++suffix})`; name = base.slice(0, 31 - tail.length) + tail; }
      used.add(name.toLocaleLowerCase("en")); sheet = workbook.addWorksheet(name); sheets.set(category, sheet);
      sheet.columns = columns.map(key => ({ key, header: available.get(key)!.label, width: 24 }));
      sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F81BD" } };
      sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
    }
    const values: Record<CustomerExportColumn, string | number> = { serial: a.serialNumber, name: a.product.name, model: a.product.modelNumber, vendor: a.product.vendor, category, attributes: JSON.stringify(a.product.attributes ?? {}), status: labels[a.status] || a.status, warehouse: a.warehouse.name, rack: a.rack?.name || "", rackUnit: a.rackUnit || "", shelf: a.shelfBin?.shelf.name || "", bin: a.shelfBin?.name || "", supplier: a.supplier?.name || "", purchaseDate: a.purchaseDate?.toISOString().slice(0, 10) || "", warrantyMonths: a.warrantyMonths ?? "", warrantyExpiry: a.warrantyExpiry?.toISOString().slice(0, 10) || "" };
    sheet.addRow(Object.fromEntries(columns.map(key => [key, values[key]])));
  }
  const bytes = await workbook.xlsx.writeBuffer();
  return new NextResponse(new Uint8Array(bytes), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": "attachment; filename=thiet-bi.xlsx", "Cache-Control": "no-store" } });
}
