/* eslint-disable @typescript-eslint/no-require-imports */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function loadTypeScript(relativePath) {
  const filename = path.resolve(__dirname, "..", relativePath);
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
  const loadedModule = new Module(filename, require.main);
  loadedModule.filename = filename;
  loadedModule.paths = Module._nodeModulePaths(path.dirname(filename));
  loadedModule._compile(compiled.outputText, filename);
  return loadedModule.exports;
}

const { isSessionCurrent, sessionDeadline, SESSION_IDLE_MS, SESSION_ABSOLUTE_MS } = loadTypeScript("lib/session-policy.ts");
const { checkRackOverlap } = loadTypeScript("lib/rack-utils.ts");
const { parseDateOnly, calculateWarrantyExpiry, parseProcurementInput } = loadTypeScript("lib/procurement.ts");
const { compareComponentSlots } = loadTypeScript("lib/server-slots.ts");
const { chooseMatchingCategory } = loadTypeScript("lib/asset-category-selection.ts");

test("chọn danh mục có kết quả và giữ danh mục hiện tại khi phù hợp", () => {
  const categories = [{ code: "SERVER" }, { code: "MEMORY" }, { code: "STORAGE" }];
  assert.equal(chooseMatchingCategory("SERVER", categories, { MEMORY: 2, STORAGE: 4 }), "MEMORY");
  assert.equal(chooseMatchingCategory("STORAGE", categories, { MEMORY: 2, STORAGE: 4 }), "STORAGE");
  assert.equal(chooseMatchingCategory("SERVER", categories, {}), "SERVER");
});

test("sắp xếp BAY và DIMM theo số, vị trí trống xuống cuối", () => {
  const values = ["Bay 10", null, "Bay 2", "Bay 1", "Bay 9"];
  assert.deepEqual(values.map(installSlotName => ({ installSlotName })).sort(compareComponentSlots).map(item => item.installSlotName), ["Bay 1", "Bay 2", "Bay 9", "Bay 10", null]);
  const dimms = ["DIMM 12", "DIMM 2", "DIMM 1"];
  assert.deepEqual(dimms.map(installSlotName => ({ installSlotName })).sort(compareComponentSlots).map(item => item.installSlotName), ["DIMM 1", "DIMM 2", "DIMM 12"]);
  assert.ok(compareComponentSlots({ installSlotName: "Bay 1", serialNumber: "SN2" }, { installSlotName: "Bay 1", serialNumber: "SN10" }) < 0);
});

test("tính ngày bảo hành theo tháng, bao gồm cuối tháng và năm nhuận", () => {
  assert.equal(calculateWarrantyExpiry("2024-01-31", 1), "2024-02-29");
  assert.equal(calculateWarrantyExpiry("2025-01-31", 1), "2025-02-28");
  assert.equal(calculateWarrantyExpiry("2024-02-29", 12), "2025-02-28");
  assert.throws(() => parseDateOnly("2025-02-29"));
  assert.throws(() => calculateWarrantyExpiry("2025-01-01", -1));
});

test("kiểm tra dữ liệu mua hàng và giữ ngày hết hạn được nhập riêng", () => {
  const generated = parseProcurementInput({ purchaseDate: "2024-01-31", warrantyMonths: 1, purchasePrice: "12345.67" });
  assert.equal(generated.warrantyExpiry.toISOString().slice(0, 10), "2024-02-29");
  const manual = parseProcurementInput({ purchaseDate: "2024-01-31", warrantyMonths: 1, warrantyExpiry: "2024-03-15" });
  assert.equal(manual.warrantyExpiry.toISOString().slice(0, 10), "2024-03-15");
  assert.throws(() => parseProcurementInput({ purchasePrice: "-1" }));
  assert.throws(() => parseProcurementInput({ purchasePrice: "1.234" }));
  assert.throws(() => parseProcurementInput({ warrantyMonths: -1 }));
});
const { makeShelfBinNames, shelfBinKey } = loadTypeScript("lib/shelf-bin-range.ts");

test("tên ngăn tương đương không phân biệt chữ hoa và số 0 đầu", () => {
  assert.equal(shelfBinKey(" A001 "), shelfBinKey("a1"));
  assert.equal(shelfBinKey("A000"), shelfBinKey("a0"));
  assert.notEqual(shelfBinKey("A1"), shelfBinKey("B1"));
  assert.notEqual(shelfBinKey("A10"), shelfBinKey("A1"));
});

test("tạo tên ngăn theo khoảng, có hoặc không thêm số 0", () => {
  assert.deepEqual(makeShelfBinNames("A", 1, 3, 1), ["A1", "A2", "A3"]);
  assert.deepEqual(makeShelfBinNames("A", 9, 11, 2), ["A09", "A10", "A11"]);
  assert.deepEqual(makeShelfBinNames("", 1, 1, 1), ["1"]);
});

test("từ chối khoảng ngăn không hợp lệ hoặc quá 100 ngăn", () => {
  for (const args of [["A", 0, 2, 1], ["A", 3, 2, 1], ["A", 1, 101, 1], ["A", 1, 2, 7], ["A", 1.5, 2, 1], ["A".repeat(95), 1, 2, 1]]) assert.throws(() => makeShelfBinNames(...args));
});

test("phiên hết hạn sau 2 giờ không hoạt động", () => {
  const start = 1_700_000_000_000;
  const token = { loginAt: start, activeAt: start };
  assert.equal(isSessionCurrent(token, start + SESSION_IDLE_MS - 1), true);
  assert.equal(isSessionCurrent(token, start + SESSION_IDLE_MS), false);
});

test("phiên hết hạn tuyệt đối sau 12 giờ dù có hoạt động", () => {
  const start = 1_700_000_000_000;
  const token = { loginAt: start, activeAt: start + SESSION_ABSOLUTE_MS - 1 };
  assert.equal(sessionDeadline(token, start + SESSION_ABSOLUTE_MS - 1), start + SESSION_ABSOLUTE_MS);
  assert.equal(isSessionCurrent(token, start + SESSION_ABSOLUTE_MS), false);
});

test("phiên thiếu hoặc có mốc thời gian không hợp lệ bị từ chối", () => {
  const now = 1_700_000_000_000;
  assert.equal(isSessionCurrent({}, now), false);
  assert.equal(isSessionCurrent({ loginAt: now + 1, activeAt: now + 1 }, now), false);
  assert.equal(isSessionCurrent({ loginAt: now - 1, activeAt: now - 2 }, now), false);
});

test("phát hiện vùng U trùng và cho phép vị trí liền kề", () => {
  const devices = [{ id: "a", rackUnit: 4, uHeight: 2 }];
  assert.equal(checkRackOverlap(5, 2, devices), true);
  assert.equal(checkRackOverlap(6, 2, devices), false);
  assert.equal(checkRackOverlap(4, 2, devices, "a"), false);
});
