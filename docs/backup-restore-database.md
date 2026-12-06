# Backup và phục hồi PostgreSQL

## Phạm vi và lưu ý

- VPS chạy PostgreSQL trong container `warehouse-db`; không nhầm với các container PostgreSQL trên Mac.
- Backup SQL chứa dữ liệu nội bộ và có thể bao gồm password hash. Giới hạn quyền truy cập; không commit hoặc chia sẻ file backup.
- Restore ghi đè production có thể mất dữ liệu mới và gây gián đoạn. Chỉ thực hiện sau khi xác nhận đúng file, database đích, backup mới, thời gian gián đoạn và phương án rollback.
- Không dùng `prisma db push`, `prisma migrate dev` hoặc lệnh xóa schema trên production để kiểm thử.

## Tạo backup trên VPS

Trong thư mục `/opt/apps/warehouse-system`, script `scripts/backup.sh` dùng `pg_dump` tạo SQL nén gzip và kiểm tra gzip. Mặc định script xóa các file `.sql.gz` trong thư mục backup cũ hơn số ngày lưu giữ (`BACKUP_RETENTION_DAYS`, mặc định 7 ngày). Kiểm tra script trên VPS trước khi chạy; không giả định các backup cũ sẽ được giữ.

Để tránh tác động các bản backup sẵn có, tạo một thư mục riêng cho lần backup và truyền qua biến `BACKUP_DIR`. Kiểm tra dung lượng, quyền truy cập, đầu ra của script, `gzip -t` và `sha256sum`. Lưu checksum riêng và thử phục hồi vào database thử nghiệm độc lập; gzip hợp lệ không chứng minh restore thành công.

Ví dụ bản backup đã tạo ngày 05/12/2026: `/opt/apps/warehouse-system/backups/manual-20261205-ZAe0rQ/warehouse_db_20261205_022452.sql.gz`. Vị trí và thời điểm này chỉ áp dụng cho bản cụ thể đó, không phải bản mới nhất.

## Tải về Mac và kiểm tra

Sử dụng SCP qua SSH vào thư mục riêng được bảo vệ, xác nhận checksum SHA-256 giống bản trên VPS và chạy `gzip -t`. File chứa dữ liệu nhạy cảm: dùng quyền chỉ chủ sở hữu đọc, không commit file. Thư mục `backups/` trong workspace được `.gitignore` loại trừ, nhưng vẫn phải kiểm tra `git status` trước commit.

## Phục hồi thử nghiệm local

1. Xác định PostgreSQL local chính xác và tạo database thử nghiệm mới, tuyệt đối không chọn database kho đang sử dụng.
2. Backup là SQL plain nén gzip, không phải archive `pg_restore`. Dùng `psql` tương thích với phiên bản tạo dump; bản 05/12 được tạo bởi PostgreSQL 16.13.
3. Trong DBeaver, kết nối tới database thử nghiệm, chọn **Tools → Execute script** với file SQL đã giải nén và local client PostgreSQL. Dùng native client vì dump có các lệnh psql.
4. Kiểm tra log, đối chiếu số lượng bảng quan trọng, khóa ngoại và migration. Không chạy lại dump vào database restore dở; tạo database thử nghiệm khác hoặc xử lý nguyên nhân trước.

Bản 05/12 từng dừng ở lệnh `GRANT` vì local thiếu role `inventory_mcp_readonly`: số lượng các bảng chính khớp, nhưng quyền của role chưa được phục hồi. Không tự tạo role toàn cluster nếu chưa đánh giá quyền và nhu cầu. Việc này không chứng minh restore production sẽ thành công.

## Phục hồi production

Trước khi làm: xác nhận bản backup và thời điểm cần phục hồi; kiểm tra gzip/checksum, role cần thiết, tương thích schema/migration với image ứng dụng hiện tại và dữ liệu phát sinh sau backup. Kiểm thử bản sao trên database độc lập. Xác nhận bảo trì/downtime và tạo backup hiện trạng mới trừ khi người có thẩm quyền chỉ đạo khác.

Việc restore ngày 05/12/2026 đã tạm dừng ứng dụng và cron, chạy dump trong transaction PostgreSQL với `ON_ERROR_STOP`, không dùng `CASCADE`, sau đó khởi động lại dịch vụ. Đây là thao tác theo cấu trúc database tại thời điểm đó, **không phải lệnh có thể áp dụng máy móc cho mọi lần restore**. Nếu có bảng, enum, view hoặc phụ thuộc mới, cần thiết kế và kiểm thử lại; transaction thất bại phải rollback và vẫn khởi động lại dịch vụ an toàn.

Sau restore, đối chiếu dữ liệu và trạng thái migration với backup, kiểm tra container, health HTTPS, đăng nhập và các chức năng chính. Không khẳng định thành công chỉ dựa vào health check. Ghi lại thời gian, người thực hiện, file backup, checksum, kết quả và giới hạn kiểm thử.
