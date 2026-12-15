# Danh mục API

[Tổng quan](../../PROJECT_OVERVIEW.md) · [Module](modules.md) · [Kiến trúc](architecture.md)

Danh sách dưới đây dựa trên export handler trong `app/api`; quyền và response từng nhánh chưa được kiểm chứng đầy đủ. Mọi đường dẫn có tiền tố `/api`.

Bảng này chưa bao quát mọi route mới hoặc mô tả đầy đủ request, response, quyền, validation, lỗi, transaction và side effect. Khi thực hiện một nhiệm vụ API, mở route cùng các helper và client tương ứng; không dùng bảng này làm hợp đồng API đầy đủ. Các route được gộp trong cùng một hàng có file riêng.

| Đường dẫn | Method |
|---|---|
| `/auth/[...nextauth]` | GET, POST |
| `/auth/register`, `/auth/register/verify`, `/auth/forgot-password`, `/auth/forgot-password/confirm` | POST |
| `/dashboard`, `/health`, `/movements`, `/system-history` | GET |
| `/products` | GET, POST |
| `/products/[id]` | GET, PATCH, DELETE |
| `/products/taxonomy` | GET |
| `/product-categories` | GET, POST |
| `/product-categories/[id]` | PATCH, DELETE |
| `/product-attribute-definitions` | GET, POST |
| `/product-attribute-definitions/[id]` | PATCH, DELETE |
| `/product-attribute-options` | POST, PATCH |
| `/product-attribute-options/[id]` | PATCH, DELETE |
| `/assets` | GET, POST |
| `/assets/[id]` | GET, PATCH, DELETE |
| `/assets/[id]/status`, `/assets/[id]/restore` | PATCH |
| `/assets/[id]/permanent` | DELETE |
| `/assets/recycle-bin`, `/assets/import-template` | GET |
| `/assets/export/report` | GET, POST |
| `/assets/import`, `/assets/assemble`, `/assets/disassemble`, `/assets/move-component`, `/assembly` | POST |
| `/suppliers` | GET, POST |
| `/suppliers/[id]` | PATCH, DELETE |
| `/warehouses` | GET, POST |
| `/warehouses/[id]` | GET, PATCH, DELETE |
| `/racks` | GET, POST, PATCH, DELETE |
| `/racks/[id]` | GET |
| `/rentals` | GET, POST |
| `/rentals/return` | POST |
| `/handovers` | GET, POST |
| `/handovers/[id]/return` | POST |
| `/users` | GET, POST |
| `/users/[id]` | PATCH, DELETE |
| `/users/[id]/reset-password` | POST |
| `/profile` | GET, PATCH |
| `/profile/change-password` | POST |
| `/ai/assembly/validate`, `/ai/server-specs/suggest` | POST |
| `/cron/rental-monitor` | GET |
| `/telegram/webhook` | POST |

`proxy.ts` yêu cầu session ngoài các ngoại lệ auth/login/health; bộ lọc này không thiết lập ma trận quyền. Ví dụ xóa vĩnh viễn asset kiểm tra ADMIN và các route thay đổi user kiểm tra user hiện hành; nhiều route khác không kiểm tra rõ vai trò này. Cần xác định quyền nghiệp vụ trước khi sửa endpoint. Cron và webhook cần rà soát xác thực giữa các dịch vụ; xem overview.

`/assets/export/report` yêu cầu session và tài khoản còn hoạt động. GET hỗ trợ export theo bộ lọc hiện tại hoặc điều kiện tùy chọn (`categories`, `statuses` dạng danh sách phân cách bởi dấu phẩy); thêm `countOnly=true` để lấy số lượng dự kiến. POST nhận `assetIds` để export các thiết bị được chọn. Chỉ các cột được allowlist mới được xuất; workbook nhóm thiết bị theo danh mục, mỗi danh mục là một sheet.

`/assets?status=NEEDS_ATTENTION` và export tương ứng là bộ lọc suy diễn, trả về cả `MAINTENANCE` và `FAULTY`; không phải enum `AssetStatus`. `WAREHOUSE_STOCK` và `AVAILABLE_STOCK` cũng là các bộ lọc suy diễn, không được lưu trực tiếp vào database.

Kệ/ngăn: `GET /api/shelves?warehouseId=...` liệt kê kệ, ngăn và số thiết bị gốc chưa xóa; `POST /api/shelves` tạo kệ; `PATCH/DELETE /api/shelves/[id]` đổi tên/xóa kệ; `POST /api/shelves/[id]/bins` tạo ngăn; `PATCH/DELETE /api/shelf-bins/[id]` đổi tên/xóa ngăn. Xóa kệ có ngăn hoặc ngăn còn asset/snapshot bị từ chối. `GET /api/assets?shelfBinId=...&rootOnly=true&page=1&pageSize=20` lấy thiết bị gốc trong ngăn. Các thay đổi yêu cầu session; kiểm tra `proxy.ts` và handler khi điều chỉnh phân quyền.

`POST /api/shelves/[id]/bins/batch` nhận `prefix`, `start`, `end`, `width`; tạo tối đa 100 tên liên tiếp, bỏ qua tên đã tồn tại và trả số lượng đã tạo/bỏ qua. Kiểm tra đầu vào chung tại `lib/shelf-bin-range.ts`.

Tạo hoặc đổi tên ngăn dùng cùng khóa so sánh không phân biệt hoa/thường và bỏ số 0 ở đầu nhóm số cuối (`A01` tương đương `a1`) trong từng kệ. Các endpoint ghi dùng advisory transaction lock theo kệ; dữ liệu trùng có sẵn không tự gộp. Các thao tác ghi trực tiếp ngoài những endpoint này không được khóa/kiểm tra tương đương.

Khách hàng: `GET /api/customer/assets`, `GET /api/customer/summary` và `GET /api/customer/export` chỉ trả thiết bị chưa xóa có `ownerCompanyId` của tài khoản CUSTOMER đang hoạt động. Danh sách và export dùng select giới hạn trường, không trả ghi chú, lịch sử hoặc quan hệ cha/con. `proxy.ts` chỉ cho CUSTOMER truy cập `/customer`, `/customer/assets`, ba API đọc đó và `POST /api/profile/change-password` để đổi mật khẩu của chính mình; các API nội bộ khác trả 403. API đổi mật khẩu yêu cầu mật khẩu hiện tại nhưng không thu hồi các phiên đã đăng nhập. `GET/POST /api/owner-companies` dành cho ADMIN. Thay đổi công ty được tra lại từ database mỗi lần gọi.

Danh sách khách hàng nhận `category`, `warehouse`, `status`, `search`, `page` và `attr_<key>`; thuộc tính được đối chiếu với định nghĩa đang hoạt động của danh mục có thiết bị thuộc công ty. Các giá trị gợi ý trong `summary.categoryDetails` chỉ được tổng hợp từ thiết bị của công ty đó. Export khách hàng dùng cùng điều kiện lọc với danh sách, bỏ phân trang; `scope=all` xuất toàn bộ công ty, `scope=custom` nhận nhiều `categories` và `statuses`. Cột xuất được giới hạn bởi `lib/customer-export-columns.ts`; file chia sheet theo danh mục và không bao gồm các trường nội bộ.

Mua hàng: `/suppliers` và `/suppliers/[id]` dành cho nhân viên nội bộ; không xóa NCC đã được thiết bị tham chiếu. Danh sách và export thiết bị hỗ trợ `supplierId`, `purchaseDateFrom`, `purchaseDateTo`; khách hàng chỉ thấy NCC của thiết bị thuộc công ty mình. Nhập Excel yêu cầu tên NCC đã tồn tại và hỗ trợ ngày mua, giá mua, số tháng và ngày hết hạn bảo hành; mẫu Excel có các cột tương ứng. Admin xuất được giá mua; API và allowlist export của CUSTOMER không trả trường giá mua. Ngày được nhập dạng ngày hợp lệ; quy tắc tính hạn trong `lib/procurement.ts`.
