# Báo cáo Tổng hợp Tiến trình Phát triển & Cải tiến Hệ thống qua các Đợt Phản hồi UAT (`v1.0.0` → `v1.1.0`)

> **Dự án:** Hệ thống Quản lý Chương trình đào tạo (PBL6) — Khoa Công nghệ Thông tin, Trường Đại học Bách khoa, Đại học Đà Nẵng  
> **Môi trường kiểm chứng trực tiếp:** `https://ctdt.oguri-lab.io.vn`  
> **Ngày cập nhật:** `09/12/2026` · **Phiên bản:** `v1.1.0`  
> **Nguồn phản hồi:** UAT Đợt 1 (`28/11/2026` — `Note.m4a` + trao đổi Zalo), Rà soát vận hành (`30/11/2026`), và UAT Đợt 2 (`04/12/2026` — 3 bản ghi âm ~110 phút + `docs/uat-feedback/scrap-note.txt` + `Mau DCCT 2026_He thong quan ly CTDT.docx` + `DCCT Nhap mon CNS & UDTTNT_2026.docx`)

---

## 1. Bức tranh tổng thể quá trình hoàn thiện hệ thống

Hệ thống trải qua 4 cột mốc lớn từ giai đoạn dựng nền tảng kiến trúc đến khi hoàn thiện toàn diện theo góp ý thực tế của Giảng viên, Điều phối nhóm chuyên môn, Giám đốc CTĐT, Ban lãnh đạo Khoa và Phòng Đào tạo và Bảo đảm chất lượng:

![Lộ trình phát triển và cải tiến hệ thống qua các đợt phản hồi UAT](assets/v1.1.0/01-evolution-roadmap.png)

| Giai đoạn | Thời điểm | Trọng tâm công việc | Kết quả đạt được |
|---|---|---|---|
| **Giai đoạn 1 — Nền tảng cốt lõi (`v1.0.0`)** | 10–11/2026 | Xây dựng 28 nhóm tính năng (F-00..F-28): NestJS 12 ESM, Prisma 7, PostgreSQL 18, BullMQ/Redis, React 19, Ant Design 6. | Khung CTĐT, Học phần, Đề cương, PLO/CLO, Phê duyệt đa cấp, Phiên bản & Gán khóa, API tích hợp dDUT, Sao lưu/Phục hồi. |
| **UAT Đợt 1 & Rà soát vận hành** | `28/11` – `30/11/2026` | Kiểm thử thực tế cùng Khoa CNTT & PĐT; bổ sung Ngành cấp 0, Định hướng trong phiên bản, luồng duyệt 4 cấp có Lãnh đạo Khoa, phân quyền động. | Hoàn thiện `ProgramWorkspaceLayout`, Định hướng (`ProgramTrack`), gán CTĐT hàng loạt theo khóa, sửa dung sai tín chỉ và bộ lọc URL. |
| **UAT Đợt 2 (Nghiệm thu nghiệp vụ sâu)** | `04/12/2026` | Họp góp ý trực tiếp 3 phiên (~110 phút) với đủ vai trò R1–R5; tiếp nhận Mẫu ĐCCT chuẩn 2026 và đối chiếu trực tiếp CSDL thật của Trường (`D:\dut-mirror`). | Ghi nhận **17 hạng mục `UAT2-01..UAT2-17`** bao phủ quy trình, mẫu ĐCCT 20 mục, Active Role, Khối kiến thức động, phân công GV chính/phụ, làm sạch dữ liệu thật và tài liệu bàn giao. |
| **Phát hành & Hoàn thiện `v1.1.0`** | `09/12/2026` | Triển khai trọn vẹn 17 hạng mục UAT Đợt 2, làm sạch CSDL thật trên cả local & server demo, kiểm tra sâu UI/UX và kiểm thử E2E trên 4 tài khoản demo đại diện. | **2.128 BE tests + 826 FE tests PASS** (0 lỗi build/typecheck/lint), 0 lỗi runtime/console trên server demo, dữ liệu thật chuẩn xác 100%. |

---

## 2. Sơ đồ Kiến trúc & Quy trình Cốt lõi (`v1.1.0`)

### 2.1. Quy trình Phê duyệt 4 Cấp kèm Cơ chế Bypass Cấp 2 theo Khối kiến thức
![Sơ đồ quy trình Phê duyệt 4 cấp v1.1.0](assets/v1.1.0/02-approval-workflow-v1.1.png)

### 2.2. Kiến trúc Active Role & Tổ chức Dữ liệu Thật
![Kiến trúc Active Role và Dữ liệu thật ĐHBK](assets/v1.1.0/03-active-role-and-data-architecture.png)

---

## 3. Chi tiết từng Hạng mục Cải tiến & Minh chứng Ảnh Thực tế (`https://ctdt.oguri-lab.io.vn`)

> Toàn bộ ảnh chụp dưới đây được ghi nhận trực tiếp trên hệ thống đang vận hành tại `https://ctdt.oguri-lab.io.vn` (`09/12/2026`, độ phân giải `1440×900 @2x`, không lỗi runtime).

---

### 3.1. Chuyển đổi Vai trò làm việc (Active Role) trên Sidebar & Ẩn nhóm Sinh viên/Xét tốt nghiệp (`UAT2-01`, `UAT2-04`, `UAT2-13`)
- **Phản hồi UAT:**
  - User giữ nhiều vai trò không gộp chung quyền (union); cho phép chuyển đổi nhanh vai trò đang làm việc ngay trên thanh Sidebar bên trái (không chặn ở bước đăng nhập).
  - Chuẩn hóa tên đơn vị Cấp 4 thành **`Phòng Đào tạo và Bảo đảm chất lượng`**.
  - Ẩn nhóm *Hồ sơ sinh viên / Xét tốt nghiệp* khỏi thanh điều hướng chính vì thuộc hệ thống khác (vẫn giữ nguyên API tích hợp dDUT).
- **Cải tiến đã thực hiện:**
  - Đăng nhập tự động chọn vai trò ưu tiên mặc định (`R1 → R2 → R3 → R4 → R5`) và đặt bộ chuyển vai trò dạng pill nhận diện DUT ngay dưới tên tài khoản trên Sidebar (mở dropdown hướng lên trên, hỗ trợ cả khi thu gọn Sidebar cho cả tài khoản đơn vai trò và đa vai trò).
  - Đồng bộ chặt trên Backend qua `session.activeRoleCode`, `ScopeService.loadAccess()` (có fallback an toàn nếu vai trò đang chọn bị thu hồi), và lọc chặt **Hàng đợi phê duyệt (`ApprovalQueue`)** lẫn quyền **`canDecide`** theo đúng cấp của vai trò đang chọn (`R1→Cấp 4`, `R2→Cấp 3`, `R3→Cấp 2`, `R4→Cấp 1`, `R5→rỗng`).

![Bộ chuyển vai trò Active Role trên Sidebar và thanh điều hướng tinh gọn](assets/v1.1.0/screen-00-sidebar-role-switcher.png)

---

### 3.2. Phân quyền Phạm vi chặt theo Vai trò trên 4 Tài khoản Demo (`UAT2-03`, `UAT2-14`)
- **Phản hồi UAT:** *"Người nào người nấy chỉ thấy tài nguyên của mình"* — Giảng viên (R5) chỉ thấy học phần mình giảng dạy; Điều phối (R4) chỉ thấy nhóm chuyên môn mình phụ trách và được thêm/bớt GV dạy trực tiếp; Giám đốc CTĐT (R3) chỉ thấy các CTĐT được giao; Ban lãnh đạo Khoa (R2) chỉ thấy tài nguyên thuộc Khoa mình.
- **Cải tiến đã thực hiện:**
  - Áp dụng `resolveRoleResourceScope()` đồng bộ trên danh mục **Ngành**, **CTĐT**, **Học phần** (cả danh sách, chi tiết, lịch sử lẫn **Xuất Excel thống kê**), và **Nhóm chuyên môn**.
  - Siết chặn R5 không thể xem URL chi tiết/lịch sử hoặc tạo đề xuất ĐCCT cho học phần mình không trực tiếp giảng dạy.
  - Bổ sung endpoint tra cứu ứng viên giảng viên riêng `GET /api/courses/:courseId/lecturer-candidates` để R4 chọn giảng viên giảng dạy không bị lỗi `403`.

**Minh chứng R5 — Giảng viên (`102ntt` – Nguyễn Thành Thân, Khoa CNTT):** chỉ thấy đúng **10 học phần** trực tiếp tham gia giảng dạy:
![Phạm vi R5 tài khoản 102ntt chỉ hiển thị 10 học phần đang giảng dạy](assets/v1.1.0/screen-10-r5-102ntt-scoped-courses.png)

**Minh chứng R3 — Giám đốc CTĐT (`gd.cntt`):** chỉ thấy đúng **4 CTĐT** được giao phụ trách (và có thể chuyển sang vai trò `R5` ngay trên Sidebar):
![Phạm vi R3 tài khoản gd.cntt chỉ hiển thị 4 CTĐT phụ trách](assets/v1.1.0/screen-11-r3-gdcntt-scoped-programs.png)

**Minh chứng R2 — Ban lãnh đạo Khoa (`ldk.dtvt` – PGS.TS. Phạm Văn Điện, Khoa Điện tử và Trí tuệ nhân tạo):** chỉ thấy **30 CTĐT** của Khoa Điện tử & TTNT, hoàn toàn tách biệt với Khoa CNTT:
![Phạm vi R2 tài khoản ldk.dtvt chỉ hiển thị tài nguyên Khoa Điện tử và Trí tuệ nhân tạo](assets/v1.1.0/screen-12-r2-ldkdtvt-scoped-programs.png)

---

### 3.3. Quản trị Khối kiến thức động & Cấu hình Bỏ qua duyệt Cấp 2 — Giám đốc CTĐT (`UAT2-05`)
- **Phản hồi UAT:** Không hardcode Khối kiến thức; cho phép R1 quản trị 7 Khối kiến thức chuẩn theo Mẫu ĐCCT 2026 và cấu hình bật/tắt yêu cầu duyệt Cấp 2 (Giám đốc CTĐT) theo khối (ví dụ tắt mặc định cho *Giáo dục đại cương*) kèm ghi đè ngoại lệ cho từng học phần cụ thể.
- **Cải tiến đã thực hiện:**
  - Xây dựng trang `/knowledge-blocks` gồm 2 tab: **Danh mục 7 Khối kiến thức chuẩn** và **Cấu hình duyệt Cấp 2 theo từng học phần**.
  - Có hộp thoại xác nhận rõ ràng trước khi áp dụng hàng loạt & reset ngoại lệ, có trạng thái lỗi kèm nút Thử lại và cuộn ngang bảng.
  - `RoutingPlanner` tự động đọc cấu hình khối + ngoại lệ học phần khi lập tuyến duyệt; bắt buộc chọn Khối kiến thức khi tạo/sửa Học phần.

![Quản trị 7 Khối kiến thức chuẩn và cấu hình duyệt Cấp 2](assets/v1.1.0/screen-01-knowledge-blocks.png)

---

### 3.4. Danh mục Học phần: Khối kiến thức, Cờ Cốt lõi & Xuất Excel thống kê (`UAT2-05`, `UAT2-11`, `UAT2-14`)
- **Phản hồi UAT:** Gắn Khối kiến thức cho toàn bộ học phần, bổ sung cờ **Học phần cốt lõi** (`isCore`) phục vụ đánh giá chuẩn đầu ra về sau, và thêm nút **Xuất Excel thống kê** kèm CTĐT sử dụng và danh sách giảng viên giảng dạy (chính/phụ).
- **Cải tiến đã thực hiện:**
  - Phân loại 100% học phần vào 7 Khối kiến thức chuẩn, gắn nhãn **Học phần cốt lõi**, và bổ sung endpoint `GET /api/reports/courses-summary/export` tôn trọng chặt phạm vi vai trò đang chọn (`demo` R1 xuất 2.292 dòng · `ldk.dtvt` R2 xuất 504 dòng · `gd.cntt` R3 xuất 127 dòng · `102ntt` R5 xuất 10 dòng).

![Danh mục Học phần Khoa CNTT với Khối kiến thức, nhãn vàng Cốt lõi và nút Xuất Excel thống kê](assets/v1.1.0/screen-02-courses-list.png)

**Biểu mẫu Thêm / Sửa học phần với trường bắt buộc Khối kiến thức và công tắc Học phần cốt lõi (`isCore`):**
![Biểu mẫu Thêm học phần có Khối kiến thức và công tắc Học phần cốt lõi](assets/v1.1.0/screen-02b-course-create-core.png)

---

### 3.5. Chi tiết Học phần: Phân công Giảng viên chính/phụ, ĐCCT nhúng trực tiếp & Lịch sử điều chỉnh (`UAT2-03`, `UAT2-07`)
- **Phản hồi UAT:**
  - Quan hệ N–N Giảng viên ↔ Học phần (1 Giảng viên phụ trách chính + nhiều Giảng viên đồng giảng dạy); R4 thao tác trực tiếp không cần duyệt.
  - Vào Chi tiết học phần xem ngay được Đề cương chi tiết đầy đủ và có tab **Lịch sử điều chỉnh** đánh dấu bản đang hiệu lực.
- **Cải tiến đã thực hiện:**
  - Khu vực **Giảng viên phụ trách & tham gia giảng dạy** hiển thị đầy đủ mã CB, đơn vị, nút **Đặt chính** và nút gỡ giảng viên có nhãn trợ năng rõ ràng.
  - Nhúng trực tiếp ĐCCT ngay trong trang Chi tiết học phần (gom gọn Mục 1–8 trong `<Collapse>` để không lặp lại thẻ thông tin học phần ngay phía trên) và sửa gọn bảng **Lịch sử điều chỉnh** (không xuống dòng vỡ chữ `Lần 1`, hỗ trợ cuộn ngang).

![Chi tiết Học phần 1020252: Phân công Giảng viên chính/phụ, ĐCCT nhúng và Tab Lịch sử điều chỉnh](assets/v1.1.0/screen-03-course-detail.png)

---

### 3.6. Đề cương chi tiết Học phần chuẩn 20 mục (`Mau DCCT 2026`) & Ma trận CLO–PLO Mục 12 (`UAT2-08`, `UAT2-16`)
- **Phản hồi UAT:**
  - Chuẩn hóa toàn bộ 20 mục theo `Mau DCCT 2026_He thong quan ly CTDT.docx` (6 loại phân bố thời gian dạng text `TC / tiết`, quan hệ Mục 6 & loại HP Mục 7 hiển thị dữ liệu thật, bảng CLO 5 cột, bảng Đánh giá 7 cột, Kế hoạch giảng dạy 5 cột, Tài liệu 16.1/16.2, Đạo đức khoa học điền sẵn mẫu chuẩn ĐHBK cho bản nháp mới, Cấp phê duyệt 3 chữ ký, Mục 20 Nội dung khác; bỏ bảng thống kê trực tuyến).
  - **Cải tiến trực quan Mục 12:** Thay danh sách thẻ CTĐT dàn trải bằng **bảng ma trận CLO–PLO chuẩn ĐCCT 2026** kèm ô `<Select>` tìm kiếm chọn CTĐT áp dụng và link mở nhanh trang ma trận.
  - Trình soạn thảo ĐCCT có thanh lưu dính (`sticky`), cảnh báo chưa lưu khi chuyển tab hoặc đóng trình duyệt (`beforeunload`), và giữ đủ Mục 1–8 + Mục 12 khi xem lại bản cũ trong Lịch sử.

![Đề cương chi tiết Học phần chuẩn 20 mục theo Mẫu ĐCCT ĐHBK 2026](assets/v1.1.0/screen-04-syllabus-20-sections.png)

**Cận cảnh Mục 12 — Bảng Ma trận CLO–PLO theo CTĐT được chọn (không còn dàn trải tag):**
![Bảng Ma trận Mục 12 CLO-PLO với ô chọn CTĐT](assets/v1.1.0/screen-04b-section12-clo-plo-matrix.png)

---

### 3.7. Ma trận Học phần – PLO: Checkbox trực quan + Cột Số tín chỉ (`UAT2-09`)
- **Phản hồi UAT:** Bỏ nhập trọng số thủ công → chuyển sang **Checkbox** đánh dấu đóng góp và bổ sung cột **Số tín chỉ** ngay trên bảng ma trận.
- **Cải tiến đã thực hiện:** Chuyển toàn bộ ô ma trận sang Checkbox (có `aria-label` riêng theo `Mã HP – Mã PLO`), dùng màu xanh đạt chuẩn tương phản WCAG AA (`passStrong`), bổ sung cột **SỐ TC** cố định rõ ràng.

![Ma trận Học phần - PLO với cột Số TC và dấu tích đóng góp](assets/v1.1.0/screen-05-course-plo-matrix.png)

---

### 3.8. Cây Chương trình đào tạo: Phân biệt rõ Tiên quyết / Học trước / Song hành (`UAT2-12`)
- **Phản hồi UAT:** Mũi tên Tiên quyết và Học trước trước đây vẽ giống nhau → yêu cầu phân biệt rõ ràng bằng màu sắc và kiểu nét.
- **Cải tiến đã thực hiện:** **Tiên quyết (bắt buộc thi đạt)** = nét liền màu đỏ, **Học trước** = nét liền màu xanh dương, **Song hành** = nét đứt màu cam, kèm thanh chú giải trực quan, nhãn nút chữ rõ `12px` ngắt dòng theo từ + tooltip tên đầy đủ, và **tự động cuộn ngang** đến học phần được chọn từ dropdown.

**Chọn `1024870 — Thực tập tốt nghiệp (DT_CNPM)` (HK10) trên CTĐT `CNTT-KS-CNPM`: cây tự cuộn sang HK6–HK10 và làm nổi bật 2 mũi tên đỏ Tiên quyết (`1024430 Thực tập chuyên ngành` → `1024870` → `1021743 Đồ án Tốt nghiệp`):**
![Cây Chương trình đào tạo nổi bật 2 mũi tên đỏ Tiên quyết trên CNTT-KS-CNPM](assets/v1.1.0/screen-06-course-graph.png)

**Chọn học phần chuỗi phụ thuộc nhiều bước (`1022830 — Phân tích & thiết kế giải thuật`) thể hiện rõ mũi tên Học trước (xanh dương) & Song hành (nét đứt cam):**
![Cây Chương trình đào tạo nổi bật chuỗi phụ thuộc nhiều bước](assets/v1.1.0/screen-06b-course-graph-coreq.png)

---

### 3.9. Gán CTĐT hàng loạt cho Khóa mới: Lọc đơn 1 năm (Clone nhanh) & Sạch tên CTĐT (`UAT2-10`, `UAT2-11`)
- **Phản hồi UAT:** Khi gán CTĐT cho khóa tuyển sinh mới, cần bộ lọc chọn **1 năm duy nhất** để clone nhanh danh sách CTĐT năm trước; chọn khóa bằng Checkbox; làm sạch mã khóa (`K20xx`) khỏi tên phiên bản CTĐT; sửa lỗi lệch tín chỉ khi tạo định hướng mới.
- **Cải tiến đã thực hiện:**
  - Modal **Áp dụng nhanh CTĐT hiện hành cho khóa** có bộ lọc 1 năm (`referenceYear`), tự động đối chiếu lại danh sách hợp lệ khi đổi khóa/học kỳ để không gửi nhầm dòng ẩn hoặc dòng không hợp lệ.
  - Làm sạch mã khóa `K20xx` và dấu `_` trên toàn bộ 80 CTĐT đang hoạt động; sửa `ProgramTracksService.create` tự tăng `sortOrder` tránh báo lệch tín chỉ giả.

![Modal Áp dụng nhanh CTĐT hiện hành cho khóa với bộ lọc 1 năm](assets/v1.1.0/screen-09-bulk-assign-cohort.png)

---

### 3.10. Phê duyệt cuối R1: Văn bản phê duyệt (không bắt buộc), Ngày phê duyệt & Upload file Hiệu trưởng ký duyệt (`UAT2-06`, `UAT2-02`)
- **Phản hồi UAT:**
  - Đổi `"Số quyết định"` → **`"Văn bản phê duyệt"`** (không bắt buộc), `"Ngày ký"` → **`"Ngày phê duyệt"`**, đồng bộ trên tất cả các màn hình liên quan (`FinalApprovalPage`, `ApprovalWorkflowPage`, `ReleaseCard`, `VersionHistoryPage`, `CohortDetailPage`, `SemesterDetailPage`, `InitialReleasePage`, `SyllabusHistoryTab`).
  - Cho phép R1 tải lên trực tiếp file văn bản đã được Hiệu trưởng ký duyệt ngay tại bước phê duyệt cuối (gộp trạng thái bận, chống double-submit và không tải trùng nếu thử lại).
  - Không ẩn `ReleaseCard` khi `decisionNumber` để trống.
  - Sửa Bug #10 (`RoleAssignment_active_unique` partial unique index `WHERE "revokedAt" IS NULL`) để thu hồi và bổ nhiệm lại Lãnh đạo khoa cùng ngày không bị lỗi trùng khóa.

![Màn hình Phê duyệt cuối R1 với Văn bản phê duyệt tùy chọn, Ngày phê duyệt và Upload tệp ký duyệt](assets/v1.1.0/screen-13-final-approval.png)

![Trang Quy trình Phê duyệt cập nhật đầy đủ thuật ngữ mới và cơ chế bỏ qua Cấp 2](assets/v1.1.0/screen-08-approval-workflow.png)

---

### 3.11. Làm sạch Dữ liệu Thật ĐHBK từ `D:\dut-mirror` (`UAT2-15`)
- **Phản hồi UAT:** Trước đây toàn bộ 332 giảng viên bị gán cứng vào Khoa CNTT, lẫn nhiều bản ghi rác (*"Khoa CN Thông tin"*, *"Công ty SUN"*, cán bộ nghỉ hưu `HuuTri=1`) và chưa khai thác phân công giảng dạy thật `tmHocphanGV.csv`.
- **Kết quả sau làm sạch trên server demo (`https://ctdt.oguri-lab.io.vn`):**
  - Vô hiệu hóa **109** bản ghi rác/nghỉ hưu/placeholder (giữ lại đúng tài khoản demo vận hành `ldk.dtvt`); đưa **210** giảng viên về đúng **31 Đơn vị** thực tế (`OrgUnit`).
  - Gán 100% **2.292 / 2.292 học phần** vào **7 Khối kiến thức chuẩn** (`GDDC` tắt mặc định duyệt Cấp 2).
  - Seed **6.149 dòng `CourseLecturer`** phủ 100% học phần (ưu tiên cặp giảng viên–học phần thật từ `tmHocphanGV.csv`, bổ sung giảng viên cơ hữu cùng khoa cho các học phần chưa có trong file nguồn).
  - Làm sạch tên phiên bản CTĐT dính mã khóa (`0` tên bẩn trên toàn bộ `80` CTĐT).

![Danh sách Tài khoản Giảng viên thật đã phân đúng đơn vị và lọc bỏ bản ghi rác](assets/v1.1.0/screen-07-users-real-dut.png)

---

## 4. Tổng hợp Kết quả Kiểm thử Tự động & Kiểm chứng Live 4 Tài khoản Demo

### 4.1. Bộ kiểm thử tự động & Chất lượng mã nguồn (`09/12/2026`)
| Thành phần | Kiểm tra | Kết quả |
|---|---|---|
| **Backend (`source/backend`)** | `tsc --noEmit` & `nest build` & `oxlint --type-aware` | ✅ **0 lỗi** |
| **Backend (`source/backend`)** | `vitest run` (toàn bộ 228 file test) | ✅ **2.227 / 2.227 PASS** |
| **Frontend (`source/frontend`)** | `tsc -b && vite build` & `oxlint src/` | ✅ **0 lỗi** |
| **Frontend (`source/frontend`)** | `vitest run` (toàn bộ 153 file test) | ✅ **843 / 843 PASS** |
| **Hiệu năng & UI/UX live** | `/api/auth/me` sau tối ưu `Promise.all`: **`78ms`** (từ `2.011ms`); ẩn toàn bộ trường/nút chuyển tiếng Anh (100% tiếng Việt sạch); giảm Tag Soup: `OrgUnits 54→11`, `Majors 42→20`, `Programs 39→20`; tự cuộn Cây CTĐT; 0 lỗi console/HTTP | ✅ **Đạt chuẩn** |
| **CI/CD Deploy (`main`)** | GitHub Actions run `#48266510892` (commit `f039c3e` + deploy + healthcheck) | ✅ **100% Xanh** |

### 4.2. Kiểm chứng API + Playwright E2E trực tiếp trên `https://ctdt.oguri-lab.io.vn` (4 Tài khoản Demo — Bảo toàn 100% dữ liệu)
| Tài khoản | Vai trò mặc định | Phạm vi Ngành / CTĐT / HP | Xuất Excel khớp scope | Hàng đợi duyệt (`ApprovalQueue`) | Trình duyệt (Playwright) |
|---|---|---|---|---|---|
| **`demo`** | `R1` (đổi được `R1–R5`) | `58` / `80` / `2.292` | ✅ `2.292` dòng | ✅ Tách chuẩn cấp (`R1→L4`, `R2→L3`, `R3→L2`, `R4→L1`, `R5→0`) | ✅ `0` pageErrors, `0` lỗi sau đăng nhập |
| **`102ntt`** | `R5` (Khoa CNTT) | `4` / `44` / `10` | ✅ `10` dòng | ✅ `0` mục; chặn URL chi tiết/lịch sử/CR học phần không dạy | ✅ `0` pageErrors, `0` lỗi sau đăng nhập |
| **`gd.cntt`** | `R3` (đổi được `R3 ↔ R5`) | `1` / `4` / `127` (`R5→15`) | ✅ `127` dòng | ✅ Đúng phạm vi giám đốc | ✅ `0` pageErrors, `0` lỗi sau đăng nhập |
| **`ldk.dtvt`** | `R2` (Khoa ĐT & TTNT) | `5` / `30` / `504` | ✅ `504` dòng | ✅ Không lọt dữ liệu CNTT; chặn `403` `/users` | ✅ `0` pageErrors, `0` lỗi sau đăng nhập |

- **Kiểm tra R4 chọn giảng viên:** `demo` chuyển sang `R4` gọi `GET /api/courses/:id/lecturer-candidates?q=Nguyễn` trả về **`200 OK` (30 giảng viên thật)** — xác nhận sửa triệt để lỗi `403`.
- **Bảo toàn dữ liệu trước & sau kiểm thử:** `courses: 2.292 · programs: 80 · majors: 58 · activeUsers: 334 · subjectGroups: 12 · knowledgeBlocks: 7 · changeRequests: 15` — **nguyên vẹn 100%**.
