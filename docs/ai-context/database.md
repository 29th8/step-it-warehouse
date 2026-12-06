# Database

[Tổng quan](../../PROJECT_OVERVIEW.md) · [Module](modules.md) · [API](api.md)

`prisma/schema.prisma` khai báo PostgreSQL. ProductCategory có Product và ProductAttributeDefinition; definition có ProductAttributeOption. Product chứa `attributes` JSON, có nhiều Asset. Asset thuộc Warehouse, có thể thuộc Rack hoặc ShelfBin và có quan hệ cha/con tự tham chiếu; kết nối StockMovement, RentalContract và HandoverItem. User liên kết movement và handover. HandoverRecord có nhiều HandoverItem.

Serial, modelNumber, username, category code và handover code là unique. Snapshot `previous*` của Asset lưu dữ liệu phục hồi; `previousShelfBinId` có foreign key để bảo vệ ngăn được tham chiếu. Attribute definition unique theo category/key; option unique theo definition/value. Kiểm tra cả `lib/asset-status-rules.ts`, `lib/server-slots.ts` và các transaction khi đổi bất biến.

Migration đầu chuyển enum category có sẵn thành bảng và tham chiếu bảng Product hiện hữu; chạy `migrate deploy` trên database rỗng thất bại do thiếu baseline. Các migration tiếp theo xử lý trạng thái component, snapshot xóa mềm, thanh lý, thuộc tính động, chiều cao U, slot server và kệ/ngăn. Chưa kiểm tra lịch sử production hay thực hành restore; không suy ra trạng thái production từ kiểm thử local.

`Shelf` thuộc một Warehouse, `ShelfBin` thuộc một Shelf, và Asset có thể trỏ đến ShelfBin. Tên kệ là duy nhất trong kho; tên ngăn là duy nhất trong kệ. Migration `20261206000000_shelf_locations` thêm bảng/cột không xóa dữ liệu, ràng buộc asset không đồng thời có rack và ngăn, và ngăn không bị xóa khi còn asset hoặc snapshot phục hồi. Đã thử migration này trên PostgreSQL tạm được tạo từ schema nền, chưa áp dụng vào database thực.

Các truy vấn danh sách và JSON attributes cần đo bằng dữ liệu thực tế trước khi thay index. Tình trạng thiếu index hoặc tốc độ chưa được đo; xem mục code review trong overview.
