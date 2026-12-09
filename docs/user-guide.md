# Hướng dẫn sử dụng Hệ thống Quản lý Chương trình đào tạo (PBL6 — v1.1.0)

> **Đơn vị áp dụng:** Khoa Công nghệ Thông tin — Trường Đại học Bách khoa, Đại học Đà Nẵng  
> **Phiên bản tài liệu:** `v1.1.0` (Cập nhật ngày `09/12/2026` theo phản hồi UAT Đợt 2 ngày `04/12/2026`)

---

## 1. Tổng quan hệ thống & Vai trò người dùng

Hệ thống quản lý tập trung toàn bộ vòng đời **Chương trình đào tạo (CTĐT)**, **Danh mục học phần**, **Đề cương chi tiết (ĐCCT 20 mục chuẩn ĐHBK 2026)**, **Chuẩn đầu ra (PLO/CLO)**, **Cây chương trình đào tạo**, **Quy trình đề xuất – phê duyệt 4 cấp** và **Quản lý phiên bản – gán khóa tuyển sinh**.

| Mã vai trò | Tên vai trò | Phạm vi truy cập dữ liệu | Nhiệm vụ chính |
|---|---|---|---|
| **R1** | **Phòng Đào tạo và Bảo đảm chất lượng** | Toàn trường | Quản trị danh mục Học phần, Khối kiến thức, Cấu hình duyệt Cấp 2, Đơn vị, Tài khoản, Học kỳ/Khóa; **Phê duyệt cuối (Cấp 4)**, upload văn bản Hiệu trưởng ký duyệt, ban hành phiên bản & gán khóa áp dụng. |
| **R2** | **Ban lãnh đạo Khoa** | Khoa chủ quản | Quản lý nhân sự Khoa, phê duyệt **Cấp 3 (Pool theo Khoa)** cho các đề xuất thuộc Khoa; khởi tạo đề xuất thay đổi tổ chức (Nhóm chuyên môn, Giám đốc CTĐT). |
| **R3** | **Giám đốc CTĐT** | Các CTĐT được phân công | Quản lý khung CTĐT, Định hướng (Track), PLO, Ma trận Học phần–PLO, Cây CTĐT; khởi tạo đề xuất cấp CTĐT; phê duyệt **Cấp 2 (song song)** cho các đề xuất học phần dùng trong CTĐT mình phụ trách. |
| **R4** | **Điều phối nhóm chuyên môn** | Nhóm chuyên môn được giao | Phân công trực tiếp **Giảng viên phụ trách chính / Đồng giảng dạy** cho các học phần của nhóm; phê duyệt **Cấp 1** cho đề xuất sửa học phần / ĐCCT thuộc nhóm. |
| **R5** | **Giảng viên** | Các học phần được phân công giảng dạy | Xem danh sách học phần mình giảng dạy; biên soạn ĐCCT chuẩn 20 mục; gửi đề xuất điều chỉnh ĐCCT, CLO, công thức điểm hoặc quan hệ học phần. |

> **Lưu ý về biên giới hệ thống:** Nghiệp vụ Hồ sơ sinh viên và Xét tốt nghiệp thuộc hệ thống đào tạo khác; hệ thống này cung cấp **API tích hợp (dDUT)** và đã ẩn mục Sinh viên/Xét tốt nghiệp khỏi thanh điều hướng chính để tập trung quản lý CTĐT.

---

## 2. Đăng nhập & Chọn vai trò làm việc (Active Role)

1. Truy cập địa chỉ hệ thống và đăng nhập bằng **Tên đăng nhập** (mã cán bộ hoặc tài khoản được cấp) và **Mật khẩu**.
2. **Nếu tài khoản giữ nhiều vai trò** (ví dụ vừa là *Ban lãnh đạo Khoa* vừa là *Giám đốc CTĐT* và *Giảng viên*):
   - Ngay sau khi xác thực, hệ thống hiển thị màn hình **Chọn vai trò đăng nhập**.
   - Chọn **1 vai trò** để làm việc; toàn bộ thanh menu, phạm vi danh sách học phần/CTĐT và nút thao tác sẽ được áp dụng chính xác theo vai trò đó.
3. **Chuyển đổi vai trò nhanh trong phiên làm việc:**
   - Tại góc dưới bên trái thanh Sidebar, chọn mục **Vai trò đang làm việc** để chuyển sang vai trò khác bất cứ lúc nào mà không cần đăng xuất.

![Màn hình chọn vai trò làm việc khi đăng nhập](releases/assets/v1.1.0/screen-00-active-role-picker.png)

---

## 3. Hướng dẫn cho Phòng Đào tạo và Bảo đảm chất lượng (R1)

### 3.1. Quản lý Khối kiến thức & Cấu hình bỏ qua duyệt Cấp 2 (Giám đốc CTĐT)
- Mở **Quản trị → Khối kiến thức & Duyệt Cấp 2** (`/knowledge-blocks`).
- **Tab "Danh mục Khối kiến thức":**
  - Quản lý danh mục động 7 Khối kiến thức chuẩn ĐCCT 2026 (`GDDC`, `TOAN_KHCB`, `BO_TRO`, `CSN`, `CN`, `CNCS`, `DA_TT_TN`).
  - Dùng công tắc **Mặc định qua GĐ CTĐT (Cấp 2)** để bật/tắt nhanh cho cả khối (ví dụ: tắt Cấp 2 cho *Giáo dục đại cương* để đề xuất đi thẳng từ Cấp 1 → Cấp 3 → Cấp 4).
- **Tab "Cấu hình ngoại lệ theo Học phần":**
  - Tìm kiếm học phần cụ thể và chọn `Theo mặc định khối`, `Bắt buộc qua Cấp 2`, hoặc `Miễn Cấp 2` cho từng ngoại lệ riêng lẻ.

![Quản lý Khối kiến thức và Cấu hình duyệt Cấp 2](releases/assets/v1.1.0/screen-01-knowledge-blocks.png)

### 3.2. Quản lý Danh mục Học phần & Xuất Excel thống kê
- Mở **Chương trình đào tạo → Học phần** (`/courses`).
- Nhấn **Thêm học phần** để khai báo học phần mới (chọn đầy đủ **Khối kiến thức**, **Loại học phần**, **Ký hiệu học phần**, và tích chọn **Học phần cốt lõi** nếu áp dụng).
- Nhấn **Xuất Excel thống kê** ở góc trên bên phải để tải tệp `thong-ke-hoc-phan.xlsx` gồm danh sách học phần, khối kiến thức, giảng viên phụ trách chính/đồng giảng dạy và toàn bộ CTĐT đang sử dụng học phần đó.

![Danh mục Học phần với Khối kiến thức, nhãn Cốt lõi và nút Xuất Excel](releases/assets/v1.1.0/screen-02-courses-list.png)

### 3.3. Phê duyệt cuối (Cấp 4) & Upload Văn bản Hiệu trưởng ký duyệt
- Mở **Đề xuất và phê duyệt → Chờ tôi duyệt**, chọn đề xuất ở trạng thái `Chờ Phòng Đào tạo và Bảo đảm chất lượng duyệt` và nhấn **Phê duyệt cuối**.
- Tại màn hình Phê duyệt cuối:
  - **Văn bản phê duyệt:** Nhập số văn bản (ví dụ `123/QĐ-ĐHBK`) hoặc **để trống** nếu điều chỉnh không cần số quyết định riêng.
  - **Ngày phê duyệt:** Chọn ngày phê duyệt chính thức.
  - **Học kỳ hiệu lực & Khóa áp dụng:** Chọn học kỳ bắt đầu áp dụng; nếu là đề xuất cấp CTĐT, tích chọn các khóa áp dụng bằng danh sách **Checkbox**.
  - **Đính kèm văn bản đã được Hiệu trưởng ký duyệt:** Tải tệp PDF/DOCX/ảnh có chữ ký Hiệu trưởng ngay trong form để lưu hồ sơ pháp lý và hiển thị cho các Khoa tra cứu.

### 3.4. Gán CTĐT hàng loạt cho Khóa tuyển sinh mới
- Mở **Chương trình đào tạo → Học kỳ và khóa tuyển sinh**, chọn khóa mới (ví dụ `K26`) → nhấn **Gán CTĐT hàng loạt**.
- Sử dụng bộ lọc **Sao chép từ năm tuyển sinh (chọn 1 năm)** để lọc nhanh đúng các CTĐT đang áp dụng cho khóa năm trước (hệ thống tự lấy phiên bản hiệu lực mới nhất), rà soát danh sách và xác nhận gán.

### 3.5. Quản lý Tài khoản & Nhân sự theo Đơn vị
- Mở **Quản trị → Tài khoản** (`/users`) hoặc **Quản trị → Đơn vị** (`/org-units`).
- Có thể thu hồi và bổ nhiệm lại Lãnh đạo khoa / Giám đốc CTĐT ngay trong cùng một ngày mà không bị chặn trùng bản ghi.

![Quản lý tài khoản giảng viên phân tách theo đúng Đơn vị thực tế](releases/assets/v1.1.0/screen-07-users-real-dut.png)

---

## 4. Hướng dẫn cho Điều phối nhóm chuyên môn (R4) & Giảng viên (R5)

### 4.1. Phân công Giảng viên chính / Đồng giảng dạy (R4)
1. Chuyển vai trò làm việc sang **Điều phối nhóm chuyên môn (R4)**.
2. Mở **Chương trình đào tạo → Học phần** (chỉ hiển thị các học phần thuộc nhóm chuyên môn bạn điều phối) và chọn một học phần.
3. Tại khung **Giảng viên phụ trách & tham gia giảng dạy**:
   - Nhấn **Thêm giảng viên** để gán giảng viên vào học phần (có thể chọn giảng viên trong hoặc ngoài khoa).
   - Nhấn nút **Đặt chính** để chỉ định **1 Giảng viên phụ trách chính** (chịu trách nhiệm biên soạn ĐCCT); các giảng viên còn lại ở vai trò **Đồng giảng dạy**.
   - Thao tác của R4 có hiệu lực trực tiếp, **không cần đi qua quy trình phê duyệt**.
4. Chuyển sang tab **Lịch sử điều chỉnh** trên trang chi tiết Học phần để tra cứu toàn bộ các phiên bản ĐCCT (đánh dấu rõ bản **Đang hiệu lực**) và lịch sử các đề xuất liên quan.

![Chi tiết Học phần với phân công Giảng viên chính/phụ và Quan hệ học phần](releases/assets/v1.1.0/screen-03-course-detail.png)

### 4.2. Xem & Biên soạn Đề cương chi tiết chuẩn 20 mục (ĐCCT 2026)
1. Chuyển vai trò sang **Giảng viên (R5)** — màn hình Học phần tự động lọc đúng các học phần bạn được phân công giảng dạy.
2. Mở Học phần → nhấn **Đề cương** để xem đầy đủ 20 mục theo **Mẫu ĐCCT 2026 của Trường ĐH Bách khoa**:
   - **Mục 1 – 8 (Thông tin chung):** Tự động đồng bộ từ Học phần (Mã, Ký hiệu, Số TC, Phân bố 6 loại thời gian, Giảng viên chính/phụ, Nhóm CM, Khoa, Điều kiện tham gia, Khối kiến thức).
   - **Mục 9 – 10:** Mô tả tóm tắt (Tiếng Việt / Tiếng Anh) và Mục tiêu học phần.
   - **Mục 11 – 12:** Bảng Chuẩn đầu ra (CLO) đầy đủ cột *Kiến thức*, *Kỹ năng*, *Mức tự chủ & trách nhiệm*, *Chỉ số PI (thuộc PLO)* và danh sách CTĐT liên kết ma trận CLO–PLO (`I / T / U`).
   - **Mục 13 – 14:** Nhiệm vụ sinh viên và Bảng đánh giá 7 cột (*Thành phần ĐG, Bài đánh giá, Phương pháp ĐG, Tiêu chí Rubric, Trọng số bài ĐG, Trọng số thành phần, CĐR học phần*).
   - **Mục 15:** Kế hoạch giảng dạy và học theo tuần (kèm cột *Bài đánh giá* và *CLO*).
   - **Mục 16 – 20:** Giáo trình chính (`16.1`), Tài liệu tham khảo (`16.2`), Đạo đức khoa học (`17` — hỗ trợ nút **Điền mẫu chuẩn ĐHBK**), Ngày phê duyệt (`18`), Cấp phê duyệt 3 chữ ký (`19`), Nội dung khác (`20`).
3. Để điều chỉnh đề cương đã ban hành: nhấn **Tạo đề xuất**, chọn loại đề xuất (đã sắp xếp theo đúng thứ tự mục ĐCCT), soạn trực tiếp trên bản nháp làm việc và nhấn **Gửi duyệt**.

![Đề cương chi tiết học phần chuẩn 20 mục Mẫu ĐHBK 2026](releases/assets/v1.1.0/screen-04-syllabus-20-sections.png)

---

## 5. Hướng dẫn cho Giám đốc CTĐT (R3) & Ban lãnh đạo Khoa (R2)

### 5.1. Ma trận Học phần – PLO (Dạng Checkbox + Số tín chỉ)
- Mở **Chương trình đào tạo → Danh sách chương trình → Chọn CTĐT → Chuẩn đầu ra → Ma trận học phần–PLO**.
- Bảng hiển thị sẵn cột **Số TC** bên cạnh tên học phần để Giám đốc CTĐT đối chiếu trọng lượng đóng góp.
- Khi ở chế độ chỉnh sửa (bản nháp hoặc đề xuất `OUTCOME`), chỉ cần **tích / bỏ tích Checkbox** tại ô tương ứng; nếu ô đang có liên kết CLO–PLO, hệ thống sẽ hỏi xác nhận trước khi gỡ.

![Ma trận Học phần - PLO kèm cột Số TC](releases/assets/v1.1.0/screen-05-course-plo-matrix.png)

### 5.2. Cây Chương trình đào tạo (Phân biệt màu Tiên quyết / Học trước / Song hành)
- Mở **Chương trình đào tạo → Chọn CTĐT → Phân tích → Cây chương trình đào tạo**.
- Các quan hệ giữa học phần được phân biệt trực quan theo quy ước chuẩn:
  - **Mũi tên nét liền màu đỏ:** Học phần **Tiên quyết** (bắt buộc thi đạt).
  - **Mũi tên nét liền màu xanh dương:** Học phần **Học trước** (đã đăng ký học).
  - **Đường nét đứt màu cam:** Học phần **Song hành** (học cùng học kỳ).
- Bấm vào bất kỳ ô học phần nào để tô sáng chuỗi môn cần học trước (màu xanh lá) và chuỗi môn phụ thuộc phía sau (màu cam); nhấn **Xuất PDF** để in sơ đồ.

![Cây Chương trình đào tạo phân biệt màu Tiên quyết, Học trước, Song hành](releases/assets/v1.1.0/screen-06-course-graph.png)

### 5.3. Phê duyệt Đề xuất theo Quy trình 4 cấp
- Mở **Đề xuất và phê duyệt → Chờ tôi duyệt** để xem các đề xuất đang chờ cấp mình xử lý:
  - **R4 (Cấp 1):** Duyệt chuyên môn cho đề xuất học phần/ĐCCT của nhóm.
  - **R3 (Cấp 2):** Duyệt song song các đề xuất học phần ảnh hưởng tới CTĐT mình phụ trách (các học phần thuộc khối/ngoại lệ được R1 cấu hình miễn Cấp 2 sẽ tự động bỏ qua bước này).
  - **R2 (Cấp 3):** Ban lãnh đạo Khoa duyệt theo cơ chế **Pool** (một lãnh đạo trong Khoa duyệt là hoàn tất Cấp 3).
  - **R1 (Cấp 4):** Phòng Đào tạo và Bảo đảm chất lượng phê duyệt cuối và ban hành.
- Có thể chọn **Chấp thuận**, **Trả lại để sửa** (kèm nhận xét chi tiết) hoặc **Từ chối**.

![Sơ đồ quy trình Đề xuất và Phê duyệt 4 cấp hỗ trợ Bypass Cấp 2](releases/assets/v1.1.0/02-approval-workflow-v1.1.png)

---

## 6. Xử lý sự cố thường gặp

| Tình huống | Nguyên nhân & Cách xử lý |
|---|---|
| Không thấy danh sách học phần hoặc CTĐT của Khoa khác | Kiểm tra mục **Vai trò đang làm việc** ở góc dưới Sidebar. Hệ thống lọc chặt theo vai trò đang kích hoạt (`R5` chỉ thấy học phần được phân công; `R4` chỉ thấy học phần của nhóm; `R2/R3` chỉ thấy CTĐT thuộc Khoa). |
| Không tạo được đề xuất Khung CTĐT hoặc PLO | Chỉ **Giám đốc CTĐT (R3)** hoặc **Phòng ĐT&BĐCL (R1)** mới được tạo đề xuất cấp CTĐT. Giảng viên (R5) chỉ tạo đề xuất cho Học phần / ĐCCT. |
| Đề xuất sửa học phần Đại cương không đi qua Giám đốc CTĐT | Đúng quy định nếu Phòng ĐT&BĐCL đã tắt công tắc Cấp 2 cho khối *Giáo dục đại cương* tại `/knowledge-blocks`. Xem dòng trạng thái `Bỏ qua` ở khung tiến trình duyệt. |
| Không thấy menu Hồ sơ sinh viên / Xét tốt nghiệp | Các màn hình này đã được ẩn theo phạm vi quản lý CTĐT (v1.1.0); dữ liệu và API tích hợp dDUT vẫn hoạt động bình thường. |
