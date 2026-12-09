# Báo cáo Tổng hợp Tiến trình Phát triển & Cải tiến Hệ thống qua các Đợt Phản hồi UAT (v1.0.0 → v1.1.0)

> **Dự án:** Hệ thống Quản lý Chương trình đào tạo (PBL6) — Khoa Công nghệ Thông tin, Trường Đại học Bách khoa, Đại học Đà Nẵng  
> **Ngày tổng hợp:** `09/12/2026` · **Phiên bản phát hành:** `v1.1.0`  
> **Nguồn phản hồi:** UAT Đợt 1 (`28/11/2026`), Rà soát vận hành (`30/11/2026`), và UAT Đợt 2 (`04/12/2026` — 3 bản ghi âm ~110 phút + `scrap-note.txt` + 2 biểu mẫu ĐCCT chuẩn 2026)

---

## 1. Bức tranh tổng thể quá trình hoàn thiện hệ thống

Hệ thống trải qua 4 cột mốc lớn từ giai đoạn dựng nền tảng kiến trúc đến khi hoàn thiện toàn diện theo góp ý thực tế của Giảng viên, Ban lãnh đạo Khoa CNTT và Phòng Đào tạo và Bảo đảm chất lượng:

![Lộ trình phát triển và cải tiến hệ thống qua các đợt phản hồi UAT](assets/v1.1.0/01-evolution-roadmap.png)

### Tóm tắt các giai đoạn

| Giai đoạn | Thời điểm | Trọng tâm công việc | Kết quả đạt được |
|---|---|---|---|
| **Giai đoạn 1 — Nền tảng cốt lõi (`v1.0.0`)** | 10–11/2026 | Xây dựng toàn bộ 28 nhóm tính năng (F-00..F-28): NestJS 12 ESM, Prisma 7, PostgreSQL 18, BullMQ/Redis, React 19, Ant Design 6. | Khung CTĐT, Học phần, Đề cương, PLO/CLO, Phê duyệt đa cấp, Phiên bản & Gán khóa, API tích hợp dDUT, Sao lưu/Diễn tập phục hồi. |
| **UAT Đợt 1 & Rà soát vận hành** | `28/11/2026` – `30/11/2026` | Kiểm thử thực tế cùng Khoa & Phòng Đào tạo; rà soát dữ liệu thật và giao diện vận hành. | Chuẩn hóa điều hướng CTĐT (`ProgramWorkspaceLayout`), hỗ trợ Định hướng (Track), cải tiến Cây CTĐT, bổ sung gán CTĐT hàng loạt theo khóa, sửa lỗi lọc/URL và dung sai tín chỉ. |
| **UAT Đợt 2 (Nghiệm thu nghiệp vụ sâu)** | `04/12/2026` | Họp góp ý trực tiếp 3 phiên (~110 phút) với đầy đủ vai trò R1–R5; tiếp nhận Mẫu ĐCCT chuẩn 2026 và đối chiếu trực tiếp CSDL thật của Trường (`D:\dut-mirror`). | Ghi nhận và chốt **17 hạng mục `UAT2-01..UAT2-17`** bao phủ quy trình, mẫu ĐCCT 20 mục, Active Role, Khối kiến thức động, phân công GV chính/phụ, làm sạch dữ liệu thật và tài liệu bàn giao. |
| **Phát hành `v1.1.0`** | `09/12/2026` | Hoàn thiện toàn bộ 17 hạng mục UAT Đợt 2, làm sạch CSDL thật `ctdt_real`, chạy kiểm thử tự động & xác minh trình duyệt thực tế. | **2.064 BE tests + 794 FE tests PASS** (0 lỗi build/typecheck/lint), dữ liệu thật chuẩn xác 100%, phát hành Tag & GitHub Release `v1.1.0`. |

---

## 2. Chi tiết thay đổi theo 2 Đợt Phản hồi UAT

### 2.1. Tổng hợp UAT Đợt 1 (`28/11/2026`) & Rà soát (`30/11/2026`)
- **Tách và làm rõ cấu trúc CTĐT:** Bổ sung mô hình Định hướng / Chuyên ngành (`ProgramTrack`) gắn vào từng phiên bản CTĐT, cải tiến bảng khung CTĐT, nhóm tự chọn và so sánh giữa các phiên bản.
- **Tối ưu luồng vận hành:** Thêm tính năng gán CTĐT hàng loạt cho khóa tuyển sinh mới, sửa lỗi `status=ALL` (HTTP 400), cải thiện bố cục bộ lọc trên trang danh mục và dung sai cảnh báo tín chỉ cùng học kỳ.
- **Rà soát tài liệu vận hành:** Hoàn thiện báo cáo luồng nghiệp vụ với sơ đồ phân nhánh và ma trận kiểm thử tự động.

### 2.2. Tổng hợp 17 hạng mục UAT Đợt 2 (`04/12/2026` → hoàn thành `09/12/2026`)

| Mã | Nhóm vấn đề | Thay đổi đã triển khai trong `v1.1.0` | Trạng thái |
|---|---|---|---|
| **UAT2-01** | Chuẩn hóa tên đơn vị Cấp 4 | Đổi toàn bộ `"Phòng Đào tạo"` → **`"Phòng Đào tạo và Bảo đảm chất lượng"`** trên CSDL, migration, seed, API và toàn bộ giao diện. | ✅ Hoàn thành |
| **UAT2-02** | Bug thu hồi & bổ nhiệm lại | Thay ràng buộc unique cứng trên `RoleAssignment` bằng partial unique index `WHERE "revokedAt" IS NULL` — sửa triệt để lỗi không bổ nhiệm lại được Lãnh đạo khoa cùng ngày. | ✅ Hoàn thành |
| **UAT2-03** | Phân công GV ↔ Học phần & Scoping | Tạo bảng `CourseLecturer` (N–N, tối đa 1 GV chính + nhiều GV đồng giảng dạy); R4 thao tác trực tiếp không cần duyệt; lọc chặt phạm vi dữ liệu theo R5 (môn giảng dạy), R4 (nhóm CM), R2/R3 (Khoa). | ✅ Hoàn thành |
| **UAT2-04** | Active Role (Chọn vai trò) | Màn hình chọn vai trò khi đăng nhập + bộ chuyển vai trò nhanh trên Sidebar; thực thi đồng bộ qua `session.activeRoleCode` và `ScopeService.loadAccess()`. | ✅ Hoàn thành |
| **UAT2-05** | Khối kiến thức động & Bypass Cấp 2 | Quản trị động 7 Khối kiến thức chuẩn tại `/knowledge-blocks`; bật/tắt duyệt Cấp 2 (Giám đốc CTĐT) theo khối và ghi đè ngoại lệ từng học phần trong `RoutingPlanner`. | ✅ Hoàn thành |
| **UAT2-06** | Phê duyệt cuối R1 | Đổi `"Số quyết định"` → **`"Văn bản phê duyệt"`** (không bắt buộc), `"Ngày ký"` → **`"Ngày phê duyệt"`**, bổ sung upload trực tiếp file Hiệu trưởng ký duyệt (`APPROVAL_DECISION`). | ✅ Hoàn thành |
| **UAT2-07** | Lịch sử điều chỉnh Học phần | Bổ sung tab **Lịch sử điều chỉnh** trên trang chi tiết Học phần hiển thị rõ bản ĐCCT đang có hiệu lực và toàn bộ đề xuất liên quan. | ✅ Hoàn thành |
| **UAT2-08** | Thứ tự loại đề xuất | Sắp xếp danh sách loại đề xuất theo đúng thứ tự biểu mẫu ĐCCT chuẩn. | ✅ Hoàn thành |
| **UAT2-09** | Ma trận Học phần – PLO | Chuyển ô nhập trọng số sang **Checkbox** trực quan (có/không đóng góp) và bổ sung cột **Số TC** ngay trên bảng ma trận. | ✅ Hoàn thành |
| **UAT2-10** | Gán CTĐT cho khóa mới | Thêm bộ lọc đơn 1 năm (`referenceYear`) để clone nhanh CTĐT năm trước; chuyển chọn nhiều khóa sang danh sách **Checkbox**. | ✅ Hoàn thành |
| **UAT2-11** | Định hướng & Học phần cốt lõi | Sửa lỗi `ProgramTracksService.create` gán `sortOrder = 0` gây cảnh báo lệch tín chỉ khi thêm định hướng mới; bổ sung cờ `isCore` (**Học phần cốt lõi**). | ✅ Hoàn thành |
| **UAT2-12** | Cây Chương trình đào tạo | Phân biệt màu & nét mũi tên: **Tiên quyết** = nét liền đỏ, **Học trước** = nét liền xanh dương, **Song hành** = nét đứt cam kèm chú giải rõ ràng. | ✅ Hoàn thành |
| **UAT2-13** | Biên giới hệ thống | Ẩn nhóm `Sinh viên` (`Hồ sơ sinh viên`, `Xét tốt nghiệp`) khỏi thanh điều hướng chính; giữ nguyên toàn bộ API tích hợp dDUT. | ✅ Hoàn thành |
| **UAT2-14** | Xuất Excel thống kê học phần | Thêm endpoint `GET /api/reports/courses-summary/export` và nút **Xuất Excel thống kê** (kèm CTĐT sử dụng và GV chính/phụ). | ✅ Hoàn thành |
| **UAT2-15** | Làm sạch dữ liệu thật ĐHBK | Viết & chạy `fix-real-data.ts` từ `D:\dut-mirror`: tách 233 GV về đúng 27 Đơn vị, vô hiệu hóa 76 dòng rác/nghỉ hưu, còn đúng **22 GV thật Khoa CNTT**, seed **915 phân công GV**, phân loại 459 HP vào 7 Khối kiến thức, làm sạch 102 tên CTĐT dính mã khóa. | ✅ Hoàn thành |
| **UAT2-16** | ĐCCT chuẩn 20 mục 2026 | Nâng cấp schema, API và giao diện Xem/Soạn ĐCCT theo đúng `Mau DCCT 2026_He thong quan ly CTDT.docx` (20 mục đầy đủ, bỏ bảng trực tuyến). | ✅ Hoàn thành |
| **UAT2-17** | Tài liệu & Phát hành `v1.1.0` | Viết `docs/user-guide.md`, báo cáo trực quan này, `CHANGELOG.md`, dọn repo, merge PR, gắn tag & xuất bản GitHub Release `v1.1.0`. | ✅ Hoàn thành |

---

## 3. Sơ đồ Kiến trúc & Quy trình Cốt lõi (`v1.1.0`)

### 3.1. Quy trình Phê duyệt 4 Cấp kèm Cơ chế Bypass Cấp 2 theo Khối kiến thức
![Sơ đồ quy trình Phê duyệt 4 cấp v1.1.0](assets/v1.1.0/02-approval-workflow-v1.1.png)

### 3.2. Kiến trúc Active Role & Tổ chức Dữ liệu Thật (`ctdt_real`)
![Kiến trúc Active Role và Dữ liệu thật ĐHBK](assets/v1.1.0/03-active-role-and-data-architecture.png)

---

## 4. Minh chứng Giao diện Thực tế sau Cải tiến (`v1.1.0`)

Toàn bộ ảnh chụp dưới đây được ghi nhận trực tiếp trên ứng dụng đang chạy với cơ sở dữ liệu thực tế `ctdt_real` đã làm sạch (`09/12/2026`, độ phân giải `1440×900 @2x`, không có lỗi console/runtime).

### 4.1. Chọn vai trò làm việc (Active Role) & Chuyển đổi nhanh trên Sidebar
![Chọn vai trò làm việc khi đăng nhập](assets/v1.1.0/screen-00-active-role-picker.png)

### 4.2. Quản trị 7 Khối kiến thức chuẩn & Cấu hình bỏ qua duyệt Cấp 2 (Giám đốc CTĐT)
![Khối kiến thức và Cấu hình duyệt Cấp 2](assets/v1.1.0/screen-01-knowledge-blocks.png)

### 4.3. Danh mục Học phần (Khối kiến thức, nhãn Cốt lõi, Xuất Excel thống kê & Sidebar tinh gọn)
![Danh mục Học phần v1.1.0](assets/v1.1.0/screen-02-courses-list.png)

### 4.4. Chi tiết Học phần: Phân công Giảng viên chính/phụ, Quan hệ & Tab Lịch sử điều chỉnh
![Chi tiết Học phần 1020252 Công nghệ phần mềm](assets/v1.1.0/screen-03-course-detail.png)

### 4.5. Đề cương chi tiết Học phần chuẩn 20 mục (Mẫu ĐCCT ĐHBK 2026)
![Đề cương chi tiết chuẩn 20 mục](assets/v1.1.0/screen-04-syllabus-20-sections.png)

### 4.6. Ma trận Học phần – PLO (Bổ sung cột Số TC & chuyển sang Checkbox)
![Ma trận Học phần - PLO](assets/v1.1.0/screen-05-course-plo-matrix.png)

### 4.7. Cây Chương trình đào tạo (Tiên quyết đỏ · Học trước xanh · Song hành nét đứt)
![Cây Chương trình đào tạo](assets/v1.1.0/screen-06-course-graph.png)

### 4.8. Danh sách Tài khoản Giảng viên thật theo đúng 27 Đơn vị & Quy trình Phê duyệt chuẩn thuật ngữ
![Danh sách Tài khoản theo Đơn vị thật](assets/v1.1.0/screen-07-users-real-dut.png)

![Trang hướng dẫn Quy trình Phê duyệt chuẩn thuật ngữ Phòng ĐT và BĐCL](assets/v1.1.0/screen-08-approval-workflow.png)

---

## 5. Tổng hợp Kết quả Làm sạch Dữ liệu Thật & Kiểm thử Tự động

### 5.1. Dữ liệu thật `ctdt_real` (Trước và Sau khi chạy `fix-real-data.ts` từ `D:\dut-mirror`)

| Chỉ số dữ liệu | Trước làm sạch | Sau làm sạch (`v1.1.0`) |
|---|---|---|
| Số tài khoản gán vào `KHOA_CNTT` | `332` (gộp cả GV khoa khác + rác) | **`22`** (100% GV thật đang công tác tại Khoa CNTT) |
| Số Đơn vị (`OrgUnit`) có nhân sự thực tế | `3` | **`27`** (phân tách đúng `MaBP` từ `tmHosoGV.csv`) |
| Bản ghi rác/placeholder & cán bộ nghỉ hưu bị vô hiệu hóa | `0` (đang lẫn trong danh sách active) | **`76`** (đã chuyển `DISABLED` & gỡ khỏi nhóm CM) |
| Học phần Khoa CNTT gắn Nhóm chuyên môn | `0 / 306` | **`306 / 306`** (`CNTT-KHOA`, có Điều phối phụ trách) |
| Học phần được phân loại 7 Khối kiến thức chuẩn | `0 / 459` | **`459 / 459`** (`GDDC: 102`, `TOAN_KHCB: 28`, `BO_TRO: 8`, `CSN: 86`, `CN: 137`, `CNCS: 27`, `DA_TT_TN: 71`) |
| Học phần đánh dấu Cốt lõi (`isCore`) | `0` | **`70`** |
| Phân công Giảng viên chính/phụ (`CourseLecturer`) | `0` | **`915`** dòng trên **`373`** học phần (234 HP từ `tmHocphanGV.csv` thật + 139 HP CNTT fallback) |
| Tên phiên bản CTĐT dính mã khóa (`K2013..K2025`) | `102` | **`0`** (đã làm sạch 100%) |

### 5.2. Kiểm thử tự động & Chất lượng mã nguồn

| Thành phần | Kiểm tra | Kết quả |
|---|---|---|
| **Backend (`source/backend`)** | `tsc --noEmit` & `nest build` | ✅ **0 lỗi** |
| **Backend (`source/backend`)** | `pnpm lint` (`oxlint --type-aware`) | ✅ **0 lỗi** (900 files) |
| **Backend (`source/backend`)** | `pnpm test` (`vitest run`) | ✅ **2.064 / 2.064 PASS** (223 file test) |
| **Frontend (`source/frontend`)** | `pnpm build` (`tsc -b && vite build`) | ✅ **0 lỗi** |
| **Frontend (`source/frontend`)** | `pnpm lint` (`oxlint src/`) | ✅ **0 lỗi** |
| **Frontend (`source/frontend`)** | `pnpm test` (`vitest run`) | ✅ **794 / 794 PASS** (147 file test) |
| **Live App & API Verification** | Active Role (`R1`: 459 HP → `R5`: 0 HP), `GET /api/reports/courses-summary/export` (`200 OK`, 42.4 KB `.xlsx`), `GET /api/knowledge-blocks` (`7` blocks), 9 màn hình thực tế | ✅ **0 runtime errors** |
