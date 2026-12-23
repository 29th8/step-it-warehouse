const test = require("node:test");
const assert = require("node:assert/strict");
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const ExcelJS = require("exceljs");

test("procurement: supplier, dates, import, export and customer access", { skip: process.env.PROCUREMENT_INTEGRATION !== "1" }, async () => {
  const database = new URL(process.env.DATABASE_URL || "");
  assert.equal(database.hostname, "127.0.0.1"); assert.equal(database.port, "55442"); assert.equal(database.pathname, "/procurement_test");
  const db = new PrismaClient();
  const base = "http://127.0.0.1:3113";
  const suffix = Date.now().toString();
  try {
    const password = "temporary-test-password";
    const company = await db.ownerCompany.create({ data: { name: `Test company ${suffix}` } });
    const hash = await bcrypt.hash(password, 10);
    const admin = await db.user.create({ data: { username: `admin${suffix}`, name: `admin${suffix}`, passwordHash: hash, role: "ADMIN" } });
    const customer = await db.user.create({ data: { username: `customer${suffix}`, name: `customer${suffix}`, passwordHash: hash, role: "CUSTOMER", ownerCompanyId: company.id } });
    const warehouse = await db.warehouse.create({ data: { name: `Kho ${suffix}` } });
    const category = await db.productCategory.create({ data: { name: "Test", code: `TEST${suffix}` } });
    const product = await db.product.create({ data: { name: "Test product", modelNumber: `MODEL${suffix}`, categoryId: category.id, vendor: "Test" } });
    async function login(user) {
      const csrfResponse = await fetch(`${base}/api/auth/csrf`); const csrf = await csrfResponse.json();
      const initial = csrfResponse.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
      const response = await fetch(`${base}/api/auth/callback/credentials`, { method: "POST", redirect: "manual", headers: { cookie: initial, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ csrfToken: csrf.csrfToken, username: user.username, password, callbackUrl: base }) });
      const cookie = response.headers.getSetCookie().map(value => value.split(";")[0]).join("; "); assert.match(cookie, /next-auth\.session-token=/); return cookie;
    }
    const staff = await login(admin); const viewer = await login(customer);
    const request = (path, cookie, method = "GET", body) => fetch(base + path, { method, headers: { cookie, ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const supplierResponse = await request("/api/suppliers", staff, "POST", { name: `NCC ${suffix}` }); assert.equal(supplierResponse.status, 201);
    const supplier = (await supplierResponse.json()).data;
    assert.equal((await request("/api/suppliers", viewer)).status, 403);
    const payload = { serialNumber: `SN${suffix}`, productId: product.id, warehouseId: warehouse.id, owner: company.name, supplierId: supplier.id, purchaseDate: "2024-01-31", purchasePrice: "123456.50", warrantyMonths: 1 };
    const create = await request("/api/assets", staff, "POST", payload); assert.equal(create.status, 201, await create.clone().text());
    const asset = await create.json();
    assert.equal(asset.warrantyExpiry.slice(0, 10), "2024-02-29");
    const copied = await request("/api/assets", staff, "POST", { serialNumber: `COPY${suffix}`, productId: product.id, warehouseId: warehouse.id });
    assert.equal(copied.status, 201);
    const copiedAsset = await copied.json();
    for (const key of ["supplierId", "purchaseDate", "purchasePrice", "warrantyMonths", "warrantyExpiry"]) assert.equal(copiedAsset[key], null);
    const edit = await request(`/api/assets/${asset.id}`, staff, "PATCH", { warrantyExpiry: "2024-03-15" }); assert.equal(edit.status, 200, await edit.clone().text());
    assert.equal((await edit.json()).warrantyExpiry.slice(0, 10), "2024-03-15");
    const editMonths = await request(`/api/assets/${asset.id}`, staff, "PATCH", { warrantyMonths: 2 }); assert.equal(editMonths.status, 200, await editMonths.clone().text());
    assert.equal((await editMonths.json()).warrantyExpiry.slice(0, 10), "2024-03-15");
    const automatic = await request(`/api/assets/${copiedAsset.id}`, staff, "PATCH", { purchaseDate: "2024-01-31", warrantyMonths: 1 }); assert.equal(automatic.status, 200, await automatic.clone().text());
    assert.equal((await automatic.json()).warrantyExpiry.slice(0, 10), "2024-02-29");
    assert.equal((await request(`/api/suppliers/${supplier.id}`, staff, "DELETE")).status, 409);
    const filtered = await (await request(`/api/assets?pageSize=20&supplierId=${supplier.id}&purchaseDateFrom=2024-01-31&purchaseDateTo=2024-01-31`, staff)).json();
    assert.equal(filtered.total, 1);
    const list = await (await request("/api/customer/assets", viewer)).json(); assert.equal(list.total, 1); assert.equal(list.data[0].supplier.name, supplier.name); assert.equal("purchasePrice" in list.data[0], false);
    const customerExport = await request("/api/customer/export?columns=serial,supplier,purchaseDate,warrantyMonths,warrantyExpiry,purchasePrice", viewer);
    assert.equal(customerExport.status, 200); const customerBook = new ExcelJS.Workbook(); await customerBook.xlsx.load(Buffer.from(await customerExport.arrayBuffer()));
    assert.doesNotMatch(JSON.stringify(customerBook.worksheets[0].getSheetValues()), /123456|Giá mua/);
    const staffExport = await request("/api/assets/export/report?columns=serialNumber,supplier,purchasePrice,warrantyExpiry", staff);
    assert.equal(staffExport.status, 200); const staffBook = new ExcelJS.Workbook(); await staffBook.xlsx.load(Buffer.from(await staffExport.arrayBuffer())); assert.match(JSON.stringify(staffBook.worksheets[0].getSheetValues()), /123456/);
    const workbook = new ExcelJS.Workbook(); const sheet = workbook.addWorksheet("Import");
    sheet.addRow(["Số serial", "Mã sản phẩm", "Tên kho", "Nhà cung cấp", "Ngày mua", "Giá mua (VND)", "Bảo hành (tháng)", "Ngày hết hạn bảo hành"]);
    sheet.addRow([`IMPORT${suffix}`, product.modelNumber, warehouse.name, supplier.name, "2025-01-31", "200000", 1, ""]);
    const form = new FormData(); form.append("file", new Blob([await workbook.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "test.xlsx");
    const imported = await fetch(`${base}/api/assets/import`, { method: "POST", headers: { cookie: staff }, body: form }); assert.equal(imported.status, 200, await imported.clone().text());
    const importedAsset = await db.asset.findUnique({ where: { serialNumber: `IMPORT${suffix}` } }); assert.ok(importedAsset); assert.equal(importedAsset.warrantyExpiry.toISOString().slice(0, 10), "2025-02-28");
  } finally { await db.$disconnect(); }
});
