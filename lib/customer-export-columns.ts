export const CUSTOMER_EXPORT_COLUMNS = [
  { key: "serial", label: "Số serial" }, { key: "name", label: "Tên sản phẩm" }, { key: "model", label: "Model" }, { key: "vendor", label: "Hãng" }, { key: "category", label: "Danh mục" }, { key: "attributes", label: "Thông số kỹ thuật" }, { key: "status", label: "Trạng thái" }, { key: "warehouse", label: "Kho" }, { key: "rack", label: "Tủ" }, { key: "rackUnit", label: "Vị trí U" }, { key: "shelf", label: "Kệ" }, { key: "bin", label: "Ngăn" }, { key: "supplier", label: "Nhà cung cấp" }, { key: "purchaseDate", label: "Ngày mua" }, { key: "warrantyMonths", label: "Bảo hành (tháng)" }, { key: "warrantyExpiry", label: "Ngày hết hạn bảo hành" },
] as const;
export type CustomerExportColumn = typeof CUSTOMER_EXPORT_COLUMNS[number]["key"];
