export function parseDateOnly(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Ngày phải có định dạng YYYY-MM-DD.");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error("Ngày không hợp lệ.");
  return date;
}

export function calculateWarrantyExpiry(purchaseDate: string, months: number): string {
  const date = parseDateOnly(purchaseDate);
  if (!date || !Number.isInteger(months) || months < 0 || months > 1200) throw new Error("Thời hạn bảo hành không hợp lệ.");
  const day = date.getUTCDate();
  const monthIndex = date.getUTCFullYear() * 12 + date.getUTCMonth() + months;
  const year = Math.floor(monthIndex / 12);
  if (year > 9999) throw new Error("Ngày hết hạn vượt giới hạn.");
  const month = monthIndex % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const result = new Date(0);
  result.setUTCFullYear(year, month, Math.min(day, lastDay));
  result.setUTCHours(0, 0, 0, 0);
  return result.toISOString().slice(0, 10);
}

export function parseProcurementInput(data: Record<string, unknown>) {
  const result: { supplierId?: string | null; purchaseDate?: Date | null; purchasePrice?: string | null; warrantyMonths?: number | null; warrantyExpiry?: Date | null } = {};
  if (data.supplierId !== undefined) {
    if (data.supplierId !== null && typeof data.supplierId !== "string") throw new Error("Nhà cung cấp không hợp lệ.");
    result.supplierId = data.supplierId ? String(data.supplierId) : null;
  }
  if (data.purchaseDate !== undefined) result.purchaseDate = parseDateOnly(data.purchaseDate);
  if (data.warrantyExpiry !== undefined) result.warrantyExpiry = parseDateOnly(data.warrantyExpiry);
  if (data.purchasePrice !== undefined) {
    if (data.purchasePrice === null || data.purchasePrice === "") result.purchasePrice = null;
    else {
      const value = String(data.purchasePrice);
      if (!/^\d{1,16}(?:\.\d{1,2})?$/.test(value)) throw new Error("Giá mua phải là số không âm, tối đa 16 chữ số và 2 chữ số thập phân.");
      result.purchasePrice = value;
    }
  }
  if (data.warrantyMonths !== undefined) {
    if (data.warrantyMonths === null || data.warrantyMonths === "") result.warrantyMonths = null;
    else {
      const value = Number(data.warrantyMonths);
      if (!Number.isInteger(value) || value < 0 || value > 1200) throw new Error("Số tháng bảo hành phải là số nguyên từ 0 đến 1200.");
      result.warrantyMonths = value;
    }
  }
  if (data.warrantyExpiry === undefined && result.purchaseDate && result.warrantyMonths !== null && result.warrantyMonths !== undefined) result.warrantyExpiry = parseDateOnly(calculateWarrantyExpiry(result.purchaseDate.toISOString().slice(0, 10), result.warrantyMonths));
  return result;
}
