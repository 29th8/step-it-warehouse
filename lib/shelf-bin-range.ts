export function shelfBinKey(name: string): string {
  return name.trim().toLowerCase().replace(/\d+$/, digits => digits.replace(/^0+(?=\d)/, ""));
}

export function makeShelfBinNames(prefix: unknown, start: unknown, end: unknown, width: unknown): string[] {
  if (typeof prefix !== "string" || prefix.trim().length > 94) throw new Error("Tiền tố không hợp lệ.");
  if (typeof start !== "number" || typeof end !== "number" || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start || end > 999999) throw new Error("Khoảng số phải từ 1 đến 999999, số cuối không nhỏ hơn số đầu.");
  if (end - start + 1 > 100) throw new Error("Mỗi lần chỉ được tạo tối đa 100 ngăn.");
  if (typeof width !== "number" || !Number.isInteger(width) || width < 1 || width > 6) throw new Error("Số chữ số phải từ 1 đến 6.");
  return Array.from({ length: end - start + 1 }, (_, index) => `${prefix.trim()}${String(start + index).padStart(width, "0")}`);
}
