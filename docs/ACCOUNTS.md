# Tài khoản đại diện cho các vai trò

Danh sách tài khoản dùng để đăng nhập thử từng vai trò khi phát triển và kiểm thử cục bộ. Không lưu mật khẩu thật hay mật khẩu cá nhân trong repository; cấu hình toàn bộ qua tệp `.env` cục bộ (đã gitignore).

## Cấu hình cục bộ (máy phát triển, Playwright)

Đặt trong `source/e2e/.env` (đã gitignore):

```dotenv
E2E_ADMIN_USERNAME=admin
E2E_ADMIN_PASSWORD=<mật-khẩu-admin-cục-bộ>
E2E_PASSWORD=<mật-khẩu-chung-tài-khoản-e2e>
```

- `E2E_ADMIN_PASSWORD`: mật khẩu quản trị cục bộ sau lần đổi bắt buộc đầu tiên.
- `E2E_PASSWORD`: mật khẩu chung của các tài khoản `e2e.*` ở mục 2 khi chạy `pnpm e2e:world` (tối thiểu 8 ký tự, có chữ và số).
- Chạy Playwright: theo [playwright-guide.md](testing/playwright-guide.md).

Ứng dụng chạy tại `http://localhost:5173` (frontend) và `http://localhost:3000` (backend). Cách chạy xem `scripts/README.md`.

## Năm vai trò cán bộ quản lý CTĐT (`R1` – `R5`)

| Mã | Vai trò | Cách có vai trò | Phạm vi |
|---|---|---|---|
| R1 | Phòng Đào tạo và Bảo đảm chất lượng | Gán thủ công | Toàn trường (quyền cao nhất) |
| R2 | Ban lãnh đạo khoa | Gán thủ công | Theo đơn vị được gán |
| R3 | Giám đốc CTĐT | **Suy ra** từ việc được chỉ định làm giám đốc chương trình | Chương trình mình phụ trách |
| R4 | Điều phối nhóm chuyên môn | **Suy ra** từ việc là điều phối của nhóm chuyên môn | Nhóm chuyên môn mình điều phối |
| R5 | Giảng viên | **Suy ra** từ việc là thành viên nhóm chuyên môn / phân công giảng dạy | Học phần được phân công |

R3, R4, R5 không gán trực tiếp như vai trò tự do: để tài khoản có vai trò này, cần tạo phân công giám đốc CTĐT hoặc thành viên nhóm chuyên môn tương ứng.

## 1. Quản trị: R1

| Tên đăng nhập | Vai trò | Mật khẩu | Ghi chú |
|---|---|---|---|
| `admin` | R1, Phòng Đào tạo và Bảo đảm chất lượng | Biến `SEED_ADMIN_PASSWORD` trong `source/backend/.env` khi chạy `pnpm prisma:seed` | Tạo bởi seed nền. Lần đăng nhập đầu bắt buộc đổi mật khẩu (`mustChangePassword`). |

## 2. Thế giới thử nghiệm E2E: R2 đến R5

Mỗi vai trò có sẵn tài khoản mẫu trong thế giới E2E (chỉ khởi tạo khi chạy lệnh bên dưới trên môi trường phát triển):

```powershell
cd source/backend
pnpm prisma:seed        # seed nền (vai trò, đơn vị, quyền); chạy một lần
pnpm e2e:world          # dựng tài khoản e2e.*, nhóm E2E-*, chương trình, học phần mẫu
pnpm e2e:purge          # gỡ toàn bộ thế giới E2E khi không cần nữa
```

| Vai trò | Tên đăng nhập | Họ tên mẫu | Cách có vai trò |
|---|---|---|---|
| R1 | `admin` (hoặc biến `E2E_ADMIN_USERNAME`) | Quản trị hệ thống | Seed nền |
| R2 | `e2e.r2.lanhdao` | TS. Lê Văn Minh | Gán thủ công R2 |
| R3 | `e2e.r3.giamdoc` | TS. Trần Thị Hương | Giám đốc một chương trình mẫu |
| R3 (thứ hai) | `e2e.r3.giamdoc2` | TS. Phạm Quốc Bảo | Giám đốc chương trình khác (kiểm tra cô lập phạm vi) |
| R4 | `e2e.r4.dieuphoi` | ThS. Nguyễn Hoàng Anh | Điều phối một nhóm chuyên môn mẫu |
| R4 (thứ hai) | `e2e.r4.dieuphoi2` | ThS. Võ Thanh Tùng | Điều phối nhóm khác |
| R5 | `e2e.r5.giangvien` | ThS. Đặng Thị Lan | Thành viên nhóm mẫu |
| R5 (thứ hai) | `e2e.r5.giangvien2` | ThS. Hồ Minh Khôi | Thành viên nhóm khác |

Các tài khoản trên chỉ dùng cho kiểm thử cục bộ, **không dùng trong môi trường thật**.

## 3. Ghi chú vận hành

- Phiên hết hạn sau 60 phút không hoạt động.
- Tài khoản E2E và `admin` mặc định chỉ để phát triển. Trước khi triển khai đổi mật khẩu quản trị, không dùng `e2e.*` và đặt `SESSION_SECRET` riêng. Xem `deploy/README.md` và `docs/operations/`.
- Muốn xem ma trận quyền của từng vai trò: đăng nhập R1, mở **Quản trị → Ma trận quyền**.
