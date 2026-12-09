# Changelog

Tất cả các thay đổi quan trọng của **Hệ thống Quản lý Chương trình đào tạo (PBL6 — Khoa CNTT, Trường ĐH Bách khoa Đà Nẵng)** được ghi nhận tại đây.

---

## [1.1.0] — 2026-12-09

Bản phát hành lớn hoàn thiện toàn bộ **17 hạng mục phản hồi UAT Đợt 2 (ngày 04/12/2026)** từ Giảng viên, Ban lãnh đạo Khoa CNTT và Phòng Đào tạo và Bảo đảm chất lượng, đồng thời làm sạch toàn diện dữ liệu thực tế từ bản sao CSDL Trường (`D:\dut-mirror`).

### Tính năng mới (Added)
- **Active Role (Chọn vai trò làm việc & Chuyển vai trò nhanh — `UAT2-04`):**
  - Người dùng giữ nhiều vai trò chọn đúng **1 vai trò đang làm việc** ngay sau khi đăng nhập hoặc chuyển đổi trực tiếp trên thanh Sidebar (`POST /api/auth/active-role`).
  - Thực thi đồng bộ ở cả Backend (`session.activeRoleCode` + `ScopeService.loadAccess`) và Frontend (menu, màn hình, phạm vi dữ liệu lọc chặt theo vai trò đang chọn).
- **Danh mục Khối kiến thức động & Cấu hình bỏ qua duyệt Cấp 2 — Giám đốc CTĐT (`UAT2-05`):**
  - Thêm trang quản trị `/knowledge-blocks` cho Phòng Đào tạo và Bảo đảm chất lượng (R1) CRUD **7 Khối kiến thức chuẩn ĐCCT 2026** (`GDDC`, `TOAN_KHCB`, `BO_TRO`, `CSN`, `CN`, `CNCS`, `DA_TT_TN`).
  - Cho phép bật/tắt yêu cầu duyệt Cấp 2 (Giám đốc CTĐT) theo từng Khối kiến thức và ghi đè ngoại lệ riêng cho từng học phần (`SKIP_REASONS.DIRECTOR_EXEMPT` trong `RoutingPlanner`).
- **Phân công Giảng viên chính / Đồng giảng dạy (N–N) trên Học phần (`UAT2-03`):**
  - Bổ sung bảng `CourseLecturer` (mỗi học phần có tối đa 1 Giảng viên phụ trách chính được bảo đảm bởi partial unique index `WHERE "isPrimary" = true` và nhiều Giảng viên đồng giảng dạy).
  - Điều phối nhóm chuyên môn (R4) và R1 thêm/bớt/đặt giảng viên chính trực tiếp trên trang chi tiết Học phần không cần qua luồng đề xuất.
- **Đề cương chi tiết (ĐCCT) chuẩn 20 mục theo Mẫu ĐHBK 2026 (`UAT2-16`):**
  - Mở rộng schema và giao diện Xem/Soạn ĐCCT theo đúng `Mau DCCT 2026_He thong quan ly CTDT.docx`: Mục 1–8 tự động tổng hợp (Mã HP, Ký hiệu HP, Số TC, Phân bố 6 loại thời gian, Giảng viên chính/phụ, Nhóm CM, Khoa, Điều kiện, Khối kiến thức); Mục 11 bảng CLO đầy đủ cột Kiến thức/Kỹ năng/Tự chủ & trách nhiệm/Chỉ số PI; Mục 12 liên kết CLO–PLO (`I/T/U`); Mục 13 Nhiệm vụ sinh viên; Mục 14 bảng Đánh giá 7 cột (Bài đánh giá, Tiêu chí Rubric, Trọng số bài ĐG); Mục 15 Kế hoạch giảng dạy 5 cột kèm Bài đánh giá; Mục 16.1/16.2 Giáo trình chính & Tài liệu tham khảo; Mục 17 Đạo đức khoa học (có nút điền mẫu chuẩn 3 câu của ĐHBK); Mục 18 Ngày phê duyệt; Mục 19 Cấp phê duyệt 3 chữ ký; Mục 20 Nội dung khác.
- **Lịch sử điều chỉnh trên trang chi tiết Học phần (`UAT2-07`):**
  - Bổ sung tab **Lịch sử điều chỉnh** hiển thị toàn bộ các phiên bản ĐCCT (đánh dấu rõ bản **Đang hiệu lực**) và các Đề xuất thay đổi đã từng tác động lên học phần.
- **Upload Văn bản phê duyệt đã có chữ ký Hiệu trưởng (`UAT2-06`):**
  - Bổ sung loại hồ sơ `APPROVAL_DECISION` cho phép R1 tải lên bản PDF/văn bản đã được Hiệu trưởng ký duyệt ngay tại màn hình Phê duyệt cuối.
- **Cờ "Học phần cốt lõi" (`isCore` — `UAT2-11`):**
  - Bổ sung trường `isCore` trên `Course` và `CurriculumItem`, hiển thị nhãn `Cốt lõi` trên danh mục và trang chi tiết Học phần để phục vụ đánh giá PLO/CLO.
- **Xuất Excel thống kê danh mục Học phần (`UAT2-14`):**
  - Thêm endpoint `GET /api/reports/courses-summary/export` và nút **Xuất Excel thống kê** trên trang Học phần (xuất mã HP, tên HP, số TC, khối kiến thức, cờ cốt lõi, nhóm CM, giảng viên chính/đồng giảng dạy và danh sách CTĐT sử dụng).
- **Tài liệu bàn giao & Báo cáo tổng hợp (`UAT2-17`):**
  - Tạo [Hướng dẫn sử dụng hệ thống](docs/user-guide.md) theo từng vai trò (R1–R5) và [Báo cáo tổng hợp tiến trình cải tiến qua các đợt phản hồi UAT](docs/releases/evolution-summary.md) kèm 3 sơ đồ kiến trúc vector và 9 ảnh chụp màn hình thực tế.

### Cải tiến (Changed)
- **Chuẩn hóa thuật ngữ chính thức (`UAT2-01`, `UAT2-06`):**
  - Đổi toàn bộ `"Phòng Đào tạo"` → **`"Phòng Đào tạo và Bảo đảm chất lượng"`** (DB, seed, BE constants, FE UI).
  - Đổi `"Số quyết định"` → **`"Văn bản phê duyệt"`** (không bắt buộc — optional) và `"Ngày ký"` → **`"Ngày phê duyệt"`**.
  - Đổi nhãn cột `"Khối"` → **`"Khối kiến thức"`** hiển thị tên đầy đủ trên Khung CTĐT.
- **Ma trận Học phần – PLO (`UAT2-09`):** Chuyển từ ô nhập trọng số sang **Checkbox** trực quan (học phần có/không đóng góp cho PLO) và bổ sung cột **Số TC** ngay trên bảng ma trận.
- **Cây Chương trình đào tạo (`UAT2-12`):** Phân biệt rõ 3 loại quan hệ bằng màu sắc & kiểu nét — **Tiên quyết**: nét liền **màu đỏ** (`#dc2626`), **Học trước**: nét liền **màu xanh dương** (`#0284c7`), **Song hành**: **nét đứt màu cam** (`#d97706`) kèm chú giải.
- **Gán CTĐT cho khóa mới (`UAT2-10`):** Thêm bộ lọc đơn 1 năm (`referenceYear`) khi gán hàng loạt để clone nhanh CTĐT của năm trước; đổi chọn nhiều khóa ở màn gán phiên bản sang danh sách **Checkbox**.
- **Thứ tự loại đề xuất (`UAT2-08`):** Sắp xếp danh sách loại đề xuất theo đúng trình tự ĐCCT chuẩn.
- **Biên giới hệ thống (`UAT2-13`):** Ẩn nhóm `Sinh viên` (`Hồ sơ sinh viên` và `Xét tốt nghiệp`) khỏi thanh điều hướng chính theo phạm vi quản lý CTĐT, giữ nguyên toàn bộ API tích hợp (dDUT) và dữ liệu nền.
- **Dọn dẹp kho lưu trữ:** Loại bỏ thư mục rác `Microsoft/` và 5 script rà soát dùng một lần ngày 30/11; bổ sung `.gitignore` cho tệp ghi âm `*.m4a` và cấu hình cục bộ `.claude/settings.local.json`.

### Sửa lỗi (Fixed)
- **Bug #10 — Thu hồi & bổ nhiệm lại Lãnh đạo khoa cùng ngày (`UAT2-02`):** Thay ràng buộc unique cứng trên `RoleAssignment` bằng partial unique index `WHERE "revokedAt" IS NULL`, cho phép thu hồi và bổ nhiệm lại cùng ngày không bị lỗi trùng khóa.
- **Bug lệch tín chỉ khi thêm Định hướng mới (`UAT2-11`):** Sửa `ProgramTracksService.create` tự động tăng `sortOrder` (`maxSort + 1` thay vì `0`) để định hướng mới trống không đẩy lên vị trí `tracks[0]` làm sai tổng tín chỉ header CTĐT.
- **Dữ liệu thật từ `D:\dut-mirror` (`UAT2-15`):** Tạo và chạy script idempotent `source/backend/prisma/fix-real-data.ts` + cập nhật `seed-people.ts`:
  - Chuyển 233 giảng viên về đúng 27 Đơn vị (`OrgUnit`) theo `MaBP`; còn đúng **22 giảng viên thật Khoa CNTT**.
  - Vô hiệu hóa 76 bản ghi rác/placeholder (`Khoa CN Thông tin`, `Công ty SUN`, `Trung tâm ngoại ngữ`, `Trường ĐH Bách khoa`, cán bộ nghỉ hưu `HuuTri=1`, `MaBP=990/999`).
  - Gán 306 học phần Khoa CNTT về nhóm chuyên môn `CNTT-KHOA`, seed **915 phân công giảng viên** (`CourseLecturer`), gán **459/459 học phần** vào 7 Khối kiến thức chuẩn (70 học phần cốt lõi), và làm sạch **102 tên phiên bản CTĐT** khỏi mã khóa (`K2013..K2025`).

---

## [1.0.0] — 2026-11-30

Bản hoàn thiện nền tảng cốt lõi và **UAT Đợt 1 (ngày 28/11/2026)**:
- Xây dựng hoàn chỉnh hệ thống Quản lý Chương trình đào tạo (NestJS 12 ESM, Prisma 7, PostgreSQL 18, Redis/BullMQ, React 19, Ant Design 6, TanStack Query).
- Đầy đủ 28 nhóm tính năng (F-00..F-28): Xác thực & phân quyền RBAC 6 vai trò (R1–R6), Đơn vị & Nhóm chuyên môn, Danh mục học phần & Quan hệ tiên quyết/tương đương, Khung CTĐT & Định hướng (Track), Kiểm tra nhất quán, Nhập/Xuất Excel, Đề cương chi tiết, PLO/CLO & Công thức điểm, Đề xuất & Phê duyệt đa cấp, Ban hành & So sánh phiên bản, Gán khóa áp dụng, Báo cáo thống kê, API tích hợp dDUT và Sao lưu/Diễn tập phục hồi.
- Tiếp thu phản hồi UAT Đợt 1 (`28/11/2026`) và rà soát production (`30/11/2026`): hoàn thiện cây CTĐT, tách rõ định hướng trong CTĐT, cải tiến bố cục lọc và cảnh báo nhất quán.
