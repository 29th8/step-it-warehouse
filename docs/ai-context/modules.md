# Bản đồ module

[Tổng quan](../../PROJECT_OVERVIEW.md) · [API](api.md) · [Dữ liệu](database.md)

Bảng là chỉ mục đường dẫn dựa trên cấu trúc và các lời gọi `fetch`; không chứng minh mọi nhánh xử lý đã được đọc hoặc kiểm thử.

| Chức năng | Module | File source chính | Entry point | Dependency liên quan |
|---|---|---|---|---|
| Sản phẩm, danh mục, thuộc tính | Products | `app/(dashboard)/products/page.tsx`, `components/products/` | `/products`, `app/api/products/route.ts` | category, definition, options, Prisma |
| Thiết bị, lọc, chi tiết | Assets | `app/(dashboard)/assets/page.tsx`, `components/inventory/asset-table.tsx`, `components/inventory/asset-action-menu.tsx`, `components/inventory/create-asset-modal.tsx`, `components/inventory/print-label-modal.tsx` | `/assets`, `app/api/assets/route.ts`, `app/api/product-categories/route.ts` | Product, Warehouse, Rack, Asset; menu ba chấm mở chi tiết, sao chép và in tem; form tạo lấy trực tiếp tên danh mục từ ProductCategory và gửi code nội bộ |
| Quét tem thiết bị | Scan | `app/(dashboard)/scan/page.tsx`, `app/(dashboard)/assets/[id]/page.tsx`, `components/inventory/print-label-modal.tsx` | `/scan`, `/assets/[id]` | Tem mới mã hóa URL theo origin lúc in; tem SN cũ vẫn tìm qua màn quét |
| Lắp ráp và slot | Inventory | `app/(dashboard)/assembly/page.tsx`, `components/inventory/assembly-config-dialog.tsx`, `lib/server-slots.ts` | `/assembly`, `app/api/assembly/route.ts` | Asset cha/con, Hermes; liên kết nằm trong sidebar và mục Thêm trên mobile; có endpoint khác cần đối chiếu |
| Import/export, thùng rác | Inventory | `components/inventory/import-asset-modal.tsx`, `components/inventory/export-assets-dialog.tsx`, `app/(dashboard)/assets/recycle-bin/page.tsx` | `app/api/assets/import/route.ts`, `app/api/assets/export/report/route.ts` | Excel, restore, Asset |
| Nhà cung cấp, mua hàng, bảo hành | Inventory | `components/inventory/procurement-fields.tsx`, `lib/procurement.ts`, `components/inventory/create-asset-modal.tsx`, `components/inventory/asset-action-menu.tsx`, `lib/customer-assets.ts` | `/assets`, `app/api/suppliers/`, `app/api/assets/`, `app/api/customer/` | Supplier, Asset, lọc ngày mua, Excel và quyền CUSTOMER; khách hàng không được nhận giá mua |
| Kho | Warehouse | `app/(dashboard)/warehouses/page.tsx`, `components/warehouse/` | `app/api/warehouses/route.ts` | Warehouse, Rack, Asset |
| Khách hàng theo chủ sở hữu | Customer | `app/customer/layout.tsx`, `app/customer/page.tsx`, `app/customer/assets/page.tsx`, `components/inventory/customer-export-dialog.tsx`, `lib/customer-assets.ts`, `app/(dashboard)/users/components/CreateUserModal.tsx`, `app/(dashboard)/users/components/EditUserModal.tsx` | `/customer`, `/customer/assets`, `app/api/customer/`, `app/api/owner-companies/`, `proxy.ts` | User, OwnerCompany, Asset; CUSTOMER chỉ xem và xuất thiết bị thuộc công ty |
| Kệ và ngăn | Warehouse | `components/warehouse/shelf-manager.tsx`, `components/warehouse/shelf-location-fields.tsx` | `/warehouses/[id]`, `app/api/shelves/`, `app/api/shelf-bins/` | Warehouse, Shelf, ShelfBin, Asset; vị trí linh kiện theo thiết bị cha |
| Rack | Racks | `app/(dashboard)/racks/`, `components/racks/`, `lib/rack-utils.ts` | `app/api/racks/route.ts` | Warehouse, Asset, vị trí U |
| Thuê và trả | Rentals | `app/(dashboard)/rentals/`, `components/rentals/` | `app/api/rentals/route.ts`, `app/api/rentals/return/route.ts` | RentalContract, Asset, cảnh báo |
| Bàn giao | Handovers | `app/(dashboard)/handovers/page.tsx` | `app/api/handovers/route.ts` | HandoverRecord, HandoverItem, Asset, User |
| Tư vấn AI | Hermes | `components/products/server-spec-ai-button.tsx`, `components/inventory/assembly-config-dialog.tsx` | `app/api/ai/` | Hermes API, dữ liệu sản phẩm |
| Cảnh báo thuê | Monitoring | `lib/rental-alert-service.ts`, `lib/email-service.ts`, `lib/telegram-bot-service.ts` | `app/api/cron/rental-monitor/route.ts` | SMTP, Telegram, cron |
| Người dùng và lịch sử | Users/history | `app/(dashboard)/users/`, `app/(dashboard)/history/` | `app/api/users/`, `app/api/system-history/` | NextAuth, User, StockMovement |
| Hồ sơ cá nhân | Profile | `app/(dashboard)/profile/`, `components/layout/header.tsx` | `app/api/profile/`, `app/api/profile/change-password/` | NextAuth, Prisma User, bcryptjs |

`components/inventory/assemble-action.tsx` có lời gọi tới `/api/assets/${parentId}/assemble`; không thấy route tương ứng trong danh mục hiện tại. Chưa xác minh component còn được sử dụng hoặc có consumer khác; không xóa dựa trên tìm kiếm tĩnh.

## Bắt đầu theo luồng

- Sản phẩm: kiểm tra trang products, `components/products/create-product-modal.tsx`, `components/products/product-attribute-manager.tsx`, sau đó route products/category/attribute và schema Product.
- Form thêm sản phẩm không hiển thị hoặc áp dụng gợi ý AI cho trường phân loại phụ `type`; API và dữ liệu sản phẩm cũ vẫn hỗ trợ trường này.
- Thiết bị: kiểm tra trang assets, `components/inventory/create-asset-modal.tsx`, `components/inventory/asset-action-menu.tsx`, các route assets và helper trạng thái/slot. Thay đổi lắp ráp cần đọc cả `app/api/assembly/route.ts` và các endpoint thao tác component khác.
- Form thêm thiết bị tìm sản phẩm theo danh mục, từ khóa và bộ lọc chuyên biệt; không dùng bộ lọc phân loại phụ `type`.
- Lọc thiết bị: số lượng danh mục dùng `categoryCounts` của `/api/assets`; khi điều kiện lọc đổi, trang giữ danh mục đang chọn nếu còn kết quả, nếu không chọn danh mục đầu tiên có kết quả. Chọn danh mục thủ công và làm mới không tự chuyển; bộ lọc thuộc tính chuyên biệt được tính trong phạm vi danh mục hiện tại và được xóa khi chọn danh mục khác.
- Sao chép thiết bị từ danh sách hoặc chi tiết: `components/inventory/asset-table.tsx` và `components/inventory/asset-action-menu.tsx` mở `components/inventory/create-asset-modal.tsx` với sản phẩm, kho, tủ, vị trí U và chủ sở hữu; serial, cha, ghi chú và các trường mua hàng/bảo hành không được sao chép. Lưu vẫn gọi `POST /api/assets` và kiểm tra trùng vị trí U.
- Mua hàng: chọn/tạo/đổi tên/xóa nhà cung cấp trong form thiết bị; import cần nhà cung cấp đã tồn tại. Xem `lib/procurement.ts` và các route import/export trước khi thay đổi tính ngày, lọc hoặc quyền; CUSTOMER được xem và xuất nhà cung cấp, ngày mua và bảo hành nhưng không được nhận giá mua.
- Trả trạng thái linh kiện rời từ `RENTED` về `IN_STOCK`: `lib/asset-status-rules.ts` cho phép khi không có hợp đồng thuê ACTIVE; hai route cập nhật asset cùng dùng helper này. Linh kiện đang gắn và các trạng thái bị khóa khác vẫn áp dụng quy tắc hiện hành.
- Kho/rack: bắt đầu từ các trang và component trong bảng, sau đó đọc `app/api/warehouses/`, `app/api/racks/` và `lib/rack-utils.ts`.
- Chọn vị trí kệ/ngăn trong form thiết bị: `ShelfLocationFields` tải danh sách trước khi hiển thị lựa chọn; vị trí lưu theo `shelfBinId`, nên nếu đã chọn kệ thì phải chọn ngăn hoặc bỏ chọn kệ. Lỗi tải danh sách không tự xóa ngăn đã lưu; thiết bị con theo vị trí thiết bị cha.
- Tạo linh kiện gắn thiết bị cha: form hiển thị vị trí của cha và không yêu cầu chọn kho. `POST /api/assets` lấy kho, tủ hoặc ngăn từ cha khi lưu; bỏ chọn cha khôi phục lựa chọn vị trí độc lập trước đó.
- Form thêm và chỉnh sửa linh kiện chọn danh mục thiết bị cha trước, sau đó tìm theo serial hoặc tên trong danh sách thiết bị chính còn rời đang trong kho. Form chỉnh sửa giữ thiết bị cha hiện tại khi chỉ đổi danh mục tìm kiếm, kể cả khi cha không còn trong kho. Trang `/assembly` có bộ lọc danh mục ở danh sách thiết bị và bộ lọc riêng trong hộp di chuyển linh kiện. Quy tắc DIMM/Bay hiện vẫn chỉ cho Server, cần đối chiếu `lib/server-slots.ts` và API trước khi thay đổi.
- Hộp lắp ráp tại `/assembly` yêu cầu chọn DIMM/Bay cho RAM/ổ cứng mới, hiển thị vị trí đang dùng và kiểm tra trùng trước khi gửi `slotAssignments`. Linh kiện cũ thiếu vị trí vẫn có thể giữ nguyên hoặc tháo. Thao tác tháo và lắp dùng hai request riêng; nếu tháo thành công nhưng lắp lỗi, giao diện báo rõ và tải lại dữ liệu.
- Chi tiết kho tại `app/(dashboard)/warehouses/[id]/page.tsx` gọi `GET /api/warehouses/[id]`: phân loại số tài sản chưa xóa, danh sách tủ và danh sách ngoài tủ/kệ có phân trang backend; click tủ mở `/racks/[id]`. Kệ/ngăn quản lý riêng, chọn ngăn để xem thiết bị gốc có phân trang. Mục Tủ Rack được ẩn khỏi điều hướng, nhưng các route `/racks` vẫn được giữ.
- Thuê: đọc `app/(dashboard)/rentals/create/page.tsx`, `app/api/rentals/route.ts`, `app/api/rentals/return/route.ts` và service cảnh báo; bàn giao: đọc trang handovers, route tạo và `app/api/handovers/[id]/return/route.ts`.
- Đăng nhập/quyền: đọc `lib/auth.ts`, `app/api/auth/[...nextauth]/route.ts`, `proxy.ts` và handler cụ thể. Deploy: đọc workflow và `scripts/deploy-vps.sh`; xem [deployment.md](deployment.md).

Chưa có ma trận đầy đủ transaction, validation và tác động chéo của từng thao tác. Agent mới vẫn phải đọc các handler liên quan trước khi sửa; các đường dẫn trên là điểm khởi đầu, không khẳng định mọi consumer đã được liệt kê.
