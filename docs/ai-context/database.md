# Database

[Tổng quan](../../PROJECT_OVERVIEW.md) · [Module](modules.md) · [API](api.md)

`prisma/schema.prisma` khai báo PostgreSQL. ProductCategory có Product và ProductAttributeDefinition; definition có ProductAttributeOption. Product chứa `attributes` JSON, có nhiều Asset. Asset thuộc Warehouse, có thể thuộc Rack hoặc ShelfBin và có quan hệ cha/con tự tham chiếu; kết nối StockMovement, RentalContract và HandoverItem. User liên kết movement và handover. HandoverRecord có nhiều HandoverItem.

Serial, modelNumber, username, category code và handover code là unique. Snapshot `previous*` của Asset lưu dữ liệu phục hồi; `previousShelfBinId` có foreign key để bảo vệ ngăn được tham chiếu. Attribute definition unique theo category/key; option unique theo definition/value. Kiểm tra cả `lib/asset-status-rules.ts`, `lib/server-slots.ts` và các transaction khi đổi bất biến.

Migration đầu chuyển enum category có sẵn thành bảng và tham chiếu bảng Product hiện hữu; chạy `migrate deploy` trên database rỗng thất bại do thiếu baseline. Các migration tiếp theo xử lý trạng thái component, snapshot xóa mềm, thanh lý, thuộc tính động, chiều cao U, slot server và kệ/ngăn. Chưa kiểm tra lịch sử production hay thực hành restore; không suy ra trạng thái production từ kiểm thử local.

`Shelf` thuộc một Warehouse, `ShelfBin` thuộc một Shelf, và Asset có thể trỏ đến ShelfBin. Tên kệ là duy nhất trong kho; tên ngăn là duy nhất trong kệ. Migration `20261206000000_shelf_locations` thêm bảng/cột không xóa dữ liệu, ràng buộc asset không đồng thời có rack và ngăn, và ngăn không bị xóa khi còn asset hoặc snapshot phục hồi. Đã thử migration này trên PostgreSQL tạm được tạo từ schema nền, chưa áp dụng vào database thực.

Ràng buộc `Asset_one_location_check` yêu cầu khi chuyển giữa tủ và ngăn, `rackId` và `shelfBinId` được cập nhật cùng một câu lệnh trong transaction; các cập nhật quan hệ riêng có thể vi phạm ràng buộc trung gian. Kiểm thử `tests/shelf-integration.test.cjs` yêu cầu database thử nghiệm có ràng buộc này; `prisma db push` một mình không tạo các CHECK trong migration SQL.

`OwnerCompany` liên kết tài khoản khách hàng và Asset qua `ownerCompanyId`. Migration `20261207000000_owner_company_access` tạo công ty theo từng giá trị `owner` cũ khớp chính xác, để trống thiết bị không có chủ sở hữu, không thay đổi vai trò USER/ADMIN cũ. Khi nhập/sửa thiết bị hoặc import, tên chủ sở hữu được đồng bộ sang liên kết công ty; luồng bàn giao chỉ thay đổi chuỗi `owner` vận hành, không chuyển quyền sở hữu công ty. Migration đã thử trên PostgreSQL tạm và được áp dụng vào database local `warehouse_backup_verify_20261205`, chưa xác minh hoặc áp dụng trên production.

Mua hàng: migration `20261214000000_asset_procurement` tạo `Supplier` và thêm vào Asset các trường tùy chọn `supplierId`, `purchaseDate`, `purchasePrice` (decimal), `warrantyMonths`, `warrantyExpiry`. Mỗi serial lưu thông tin riêng; xóa nhà cung cấp đang được tham chiếu bị từ chối. `lib/procurement.ts` kiểm tra dữ liệu và tính ngày hết hạn theo tháng, giới hạn về ngày cuối tháng khi cần; ngày hết hạn có thể được nhập thủ công. Migration đã áp dụng vào database local `warehouse_backup_verify_20261205` và thử trên PostgreSQL tách biệt; chưa xác minh hoặc áp dụng trên production. Backup local được tạo trước migration, chưa thử restore bản backup này.

Các truy vấn danh sách và JSON attributes cần đo bằng dữ liệu thực tế trước khi thay index. Tình trạng thiếu index hoặc tốc độ chưa được đo; xem mục code review trong overview.
