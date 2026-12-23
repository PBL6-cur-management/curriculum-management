# Đối soát danh mục toàn trường và kiểm thử trước demo

Ngày 23/12/2026. Áp dụng Phụ lục B của REQUIREMENTS.md, quy ước ánh xạ trong dut-real-reseed-implementation-plan.md và phạm vi đã chốt cho bản demo.

## Phạm vi

- Đọc SQL Server của trường bằng tài khoản chỉ đọc qua đường hầm đã cấu hình. Chỉ lấy các cột nghiệp vụ của đơn vị, giảng viên, phân công, ngành, học phần, khung, điều kiện, nhóm tự chọn, lịch học và khóa. Không lấy hồ sơ sinh viên, điểm, liên hệ cá nhân, tài khoản đăng nhập trường hay mật khẩu.
- Kiểm kê mọi bảng đích. Tách dữ liệu có nguồn trực tiếp, giá trị suy ra có căn cứ, dữ liệu minh họa và dữ liệu vận hành chưa xác định nguồn. Không suy ra PLO, CLO, quyết định, người duyệt hay đề cương từ tên học phần.
- Đối chiếu bằng mã nguồn và tập học phần của từng phiên bản. Bảo toàn khóa ngoại, bản nháp, phiên bản đã ban hành, tệp, luồng duyệt và tài khoản có sẵn. Không tự lấp quan hệ thiếu bằng việc thêm môn hoặc sửa số tín chỉ khai báo. Tách các trường hợp mâu thuẫn để đối chiếu.

## Thực hiện

1. Lưu số lượng trước nhập, đối chiếu nguồn và danh mục đích. Kiểm tra riêng 4130311 và 4130501, tổng tín chỉ theo định hướng, kỳ bắt đầu và khóa áp dụng.
2. Chuẩn hóa mã và loại bản ghi trùng. Ánh xạ đơn vị, học phần, giảng viên, lịch học rồi đến ngành, chương trình, phiên bản, học phần trong khung và quan hệ theo đúng từng khung. Dùng mã ổn định khi nhập lại. Giữ nguyên các thay đổi thủ công khi chưa chứng minh được nguồn.
3. Sao lưu riêng trên máy chủ. Thử nhập vào bản tách biệt, chạy lại lần hai, kiểm tra số lượng và ràng buộc. Chỉ áp dụng giao dịch đã kiểm tra. Hủy giao dịch khi có sai khác không dự kiến.
4. Kiểm thử chức năng bằng Vitest, PostgreSQL và Redis riêng. Xác minh giao diện bằng Playwright ở năm vai trò, xuất Excel, đối chiếu khung, đồ thị, mục 12, duyệt cuối và gán khóa. Không xác nhận duyệt, ghi đè phân công hay đổi quyền thật để thử.
5. Cập nhật DATA_AUDIT.md tại gốc với số liệu trước và sau, phần chưa liên kết và cách tái kiểm tra. Bản thống kê không kèm dữ liệu cá nhân.
