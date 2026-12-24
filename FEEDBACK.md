# Góp ý nghiệp vụ hệ thống quản lý CTĐT

Tài liệu lưu yêu cầu theo từng đợt nghiệm thu. Xem [yêu cầu nghiệp vụ](docs/requirement/REQUIREMENTS.md) để đối chiếu phạm vi hiện hành.

| Đợt góp ý | Phiên bản triển khai | Nội dung chính |
|---|---|---|
| 28/11/2026 | `v1.0.0` | Ngành, định hướng trong phiên bản, phê duyệt bốn cấp, phân quyền và chuyển CTĐT hàng loạt |
| 04/12/2026 | `v1.1.0`, tiếp tục hoàn thiện ở `v2.0.0` | Phân công giảng dạy, phạm vi theo vai trò, mẫu ĐCCT 2026 và báo cáo |

## Đợt 1 ngày 28/11/2026

### A. Quản lý Đơn vị (Khoa) & Nhóm chuyên môn

- **Chuẩn hóa dữ liệu đơn vị:** Dữ liệu từ bên Tổ chức Cán bộ chỉ quản lý các đơn vị hành chính nội bộ trong trường, không có các khoa/đơn vị ngoài trường. Do đó, hệ thống Đào tạo giữ danh mục quản lý riêng làm gốc và liên kết sang các phân hệ khác, nhưng cần thống nhất tên chuẩn (tránh viết tắt tùy tiện như CNTT).
- **Nhóm chuyên môn:** Mỗi khoa có mã đơn vị duy nhất (không đổi). Trong từng nhóm chuyên môn có Điều phối (có thể có nhiều điều phối) và các thành viên; admin có thể thêm thành viên, chỉ định hoặc thu hồi quyền điều phối.

### B. Quản lý CTĐT, Phiên bản & Quyết định ban hành

- **Hiệu lực của các phiên bản CTĐT:** Hiện tại hệ thống hiển thị chỉ phiên bản mới nhất là "Đang áp dụng / Đang hiệu lực". Cần phân biệt phiên bản mới nhất với phiên bản áp dụng theo khóa vì tại một thời điểm có nhiều khóa sinh viên học song song theo các phiên bản CTĐT khác nhau (vd: K26 học bản 155 tín chỉ, K27 học bản 156 tín chỉ) nên nhiều phiên bản cùng đang có hiệu lực. Đề xuất đổi nhãn thành **"Mới nhất"**.
- **Gắn Khóa tuyển sinh & Quyết định ban hành:**
  - Một CTĐT ban hành năm 2026 có thể giữ ổn định và áp dụng cho nhiều khóa liên tiếp (K26, K27, K28...) mà không cần mỗi năm tạo mới. Nếu năm sau có điều chỉnh nhỏ (1–2 môn) thì mới tạo phiên bản mới (2.0).
  - Bổ sung thông tin ban hành: Số Quyết định (vd: `1234/QĐ-ĐHBK/2026`), Ngày ban hành (bắt buộc cho chọn ngày lùi về quá khứ để nhập dữ liệu lịch sử), Hiệu lực từ học kỳ nào, Khóa áp dụng (cho chọn nhiều khóa).
  - Hiển thị Số Quyết định/Số văn bản đi kèm với số phiên bản (1.0, 2.0) ở mọi nơi (danh sách CTĐT, màn hình gắn khóa, dòng thời gian lịch sử).

### C. Đề xuất thay đổi CTĐT, Đề cương chi tiết & Ma trận CLO–PLO

- **Đổi tên trường "Số quyết định" khi đề xuất:** Cấp Khoa/Bộ môn không ban hành Quyết định (chỉ cấp Trường mới ra Quyết định) mà chỉ có Tờ trình / Giấy đề nghị. Chốt đổi nhãn trường này trong form đề xuất thành **"Số văn bản"**.
- **Chuyển vị trí nhập Khóa & Học kỳ áp dụng:** Hiện tại hệ thống để bước cuối (Phòng Đào tạo duyệt) mới chọn khóa/học kỳ áp dụng. Yêu cầu đưa ngay vào bước tạo đề xuất để người đề xuất (Khoa/Giám đốc CTĐT) khai báo rõ thay đổi áp dụng từ khóa nào, học kỳ nào; các cấp trên căn cứ vào đó để xét duyệt.
- **Nội dung cuốn CTĐT & Đề cương chi tiết học phần:**
  - CTĐT cần thể hiện đủ khung theo khối kiến thức, theo học kỳ và chuẩn đầu ra (PLO).
  - Đề cương chi tiết là phần thay đổi thường xuyên nhất: cần lưu đầy đủ nội dung (CLO, công thức điểm, tài liệu đính kèm PDF/Word...) và lưu lịch sử theo từng phiên bản/năm học.
  - Quan hệ Học phần – CTĐT: 1 mã học phần (vd: Triết học, Cơ lý thuyết) chỉ có 1 nội dung đề cương chi tiết gốc, nhưng khi dùng chung cho nhiều CTĐT sẽ ánh xạ tới các PLO khác nhau tùy CTĐT.
  - Ma trận CLO–PLO hiện còn thiếu dữ liệu và chức năng nối trực tiếp; trước mắt ưu tiên hoàn thiện quản lý học phần và quy trình điều chỉnh đề cương chi tiết.

### D. Quy trình phê duyệt nhiều cấp & Duyệt song song

Cả hai luồng duyệt đều cần bước phê duyệt của Lãnh đạo Khoa.

1. **Thay đổi Học phần / Đề cương chi tiết (4 cấp duyệt):**
   > Giảng viên (khởi tạo) → Điều phối nhóm chuyên môn → Giám đốc CTĐT → Lãnh đạo Khoa → Phòng Đào tạo.
2. **Thay đổi Chương trình Đào tạo (2 cấp duyệt):**
   > Chỉ Giám đốc CTĐT (khởi tạo) → Lãnh đạo Khoa → Phòng Đào tạo.
3. **Cơ chế duyệt song song (cho học phần dùng chung nhiều CTĐT):** Nếu 1 học phần nằm trong 5 CTĐT khác nhau, đề xuất thay đổi phải gửi song song (đồng thời) đến cả 5 Giám đốc CTĐT; khi tất cả đều duyệt xong thì mới chuyển lên cấp tiếp theo.

### E. Điều chỉnh thuật ngữ giao diện

- Đổi "Đồ thị học phần" (quan hệ tiên quyết/song hành) thành **"Cây chương trình đào tạo"**.
- Đổi cụm từ "Sức khỏe chương trình" (tính năng rà soát thiếu sót CLO/PLO, liên kết) sang thuật ngữ học vụ phù hợp hơn.

### F. Bài toán Chuyên ngành/Định hướng & Chuyển CTĐT sinh viên

- **Chuyên ngành / Định hướng con:** Ví dụ ngành CNTT có 1 cuốn CTĐT chung nhưng đến các học kỳ cuối (vd: HK 9–10) phân nhánh thành các định hướng (An toàn thông tin, Công nghệ phần mềm, Hệ thống thông tin) dùng chung 1 quyết định ban hành. Hệ thống hiện chưa hỗ trợ cấu trúc nhánh con này (cách cũ phải nhân bản thành rất nhiều CTĐT cồng kềnh).
- **Chuyển CTĐT cho sinh viên (vd: Kỹ sư ↔ Cử nhân):**
  - Thực tế sinh viên nhập học mặc định đổ vào hệ Kỹ sư, đến cuối năm 2 có thể chuyển sang Cử nhân (2 cuốn CTĐT tồn tại song song).
  - Yêu cầu hệ thống phải: (1) Lưu đầy đủ lịch sử chuyển đổi (kể cả khi sinh viên xin quay lại CTĐT cũ); (2) Hỗ trợ chọn nhiều sinh viên chuyển hàng loạt và Import/Export danh sách bằng file Excel.

### G. Sau đại học (Thạc sĩ/Tiến sĩ), Tích hợp API & Phân quyền động

- **Bổ sung trình độ đào tạo:** Thêm trình độ Thạc sĩ và Tiến sĩ vào hệ thống (hiện mới có Cử nhân, Kỹ sư).
- **Tích hợp API với hệ thống Quản lý lớp học phần:**
  - Hệ thống bên ngoài chỉ cần gọi API query dữ liệu từ hệ thống này để nhận thông tin mới nhất (không cần gọi ngược lại để sửa).
  - Khóa liên kết giữa các hệ thống phải dùng **Mã học phần**, tuyệt đối không dùng UUID nội bộ của database.
- **Phân quyền động (Dynamic Role):** Hiện tại hệ thống đang cố định 6 role cứng. Cần bổ sung chức năng tạo Role mới động và cho phép tùy chọn quyền (permissions) gắn vào role đó.

---

### Các yêu cầu của đợt 1

| Nhóm | Yêu cầu chỉnh sửa chi tiết |
| --- | --- |
| **Giao diện & Thuật ngữ** | - Đổi nhãn "Đang hiệu lực" thành "Mới nhất" (hoặc cách hiển thị cho phép nhiều phiên bản cùng hiệu lực theo khóa).<br>- Đổi nhãn "Số quyết định" trong form đề xuất thành "Số văn bản".<br>- Hiển thị Số Quyết định / Số văn bản kèm theo số phiên bản ở danh sách CTĐT, màn hình gắn khóa và lịch sử phiên bản.<br>- Đổi "Đồ thị học phần" → "Cây chương trình đào tạo".<br>- Đổi thuật ngữ "Sức khỏe chương trình" sang từ học vụ phù hợp hơn. |
| **Nghiệp vụ CTĐT & Đề cương** | - Cho phép chọn ngày ban hành lùi về quá khứ để cập nhật dữ liệu cũ.<br>- Đưa trường chọn Khóa áp dụng & Học kỳ áp dụng lên ngay bước tạo đề xuất thay đổi (cả CTĐT lẫn Đề cương chi tiết).<br>- Bổ sung trình độ Thạc sĩ, Tiến sĩ.<br>- Sửa lỗi khi gắn khóa / tạo đề xuất thiếu Giám đốc CTĐT và hoàn thiện lưu lịch sử phiên bản đề cương chi tiết. |
| **Luồng phê duyệt** | - Bổ sung cấp Lãnh đạo Khoa vào cả 2 luồng duyệt (trước Phòng Đào tạo).<br>- Giới hạn chỉ Giám đốc CTĐT mới được khởi tạo đề xuất thay đổi CTĐT.<br>- Cài đặt duyệt song song ở cấp Giám đốc CTĐT đối với học phần dùng chung cho nhiều CTĐT. |
| **Chuyển CTĐT Sinh viên** | - Lưu toàn bộ lịch sử chuyển CTĐT của sinh viên.<br>- Bổ sung chuyển hàng loạt (chọn nhiều sinh viên) và Import/Export file Excel. |
| **Phân quyền & Tích hợp** | - Nâng cấp phần phân quyền hỗ trợ tạo Role mới động (Dynamic Role) thay vì fix cứng 6 role.<br>- Chuẩn hóa API đồng bộ liên hệ thống sử dụng Mã học phần (không dùng UUID nội bộ). |
| **Vấn đề chờ chốt thêm** | - Thiết kế cấu trúc quản lý Chuyên ngành / Định hướng con nằm trong 1 CTĐT. |

---

### Ngành, chuyên ngành và định hướng CTĐT

#### Quản lý ngành

- Bổ sung **cấp 0 (level 0): Ngành**.
- **Đơn vị quản lý:** Phòng Đào tạo.

#### Đề xuất phân nhánh trong từng phiên bản CTĐT

- CTĐT có các phiên bản **1.0, 2.0, 3.0, …**.
- Đề xuất bổ sung một cấp **định hướng / chuyên ngành** bên trong mỗi phiên bản. Ví dụ: phiên bản **1.0** có các định hướng **A, B, C** để sinh viên lựa chọn.
- Khi sao chép (clone) sang phiên bản mới, sao chép cả các định hướng / chuyên ngành thuộc phiên bản đó.

#### Nội dung cần làm rõ

- Quan hệ giữa **Ngành → Chuyên ngành → CTĐT** và đề xuất **định hướng nằm trong từng phiên bản CTĐT** cần được thống nhất cấu trúc rõ ràng (gồm phần khung chung và các nhánh định hướng chuyên ngành).
- Cần xác định rõ quy tắc học bắt buộc hay tự chọn đối với các học phần thuộc từng chuyên ngành/định hướng đã chọn, cũng như đối chiếu danh mục ngành đào tạo chuẩn theo cổng tuyển sinh ĐHBK Đà Nẵng (`https://tuyensinh.dut.udn.vn/`).

---

## Đợt 2 ngày 04/12/2026

Các yêu cầu sau được rà soát ngày 09/12/2026 theo bộ mẫu ĐCCT 2026.

### Phân công giảng dạy Học phần & Phạm vi dữ liệu theo vai trò
- **Quan hệ Giảng viên ↔ Học phần (N–N):** Một học phần có nhiều giảng viên cùng giảng dạy (gồm **1 Giảng viên phụ trách chính** chịu trách nhiệm soạn ĐCCT và các **Giảng viên đồng giảng dạy / phụ**, kể cả giảng viên mời ngoài khoa). Một học phần chỉ thuộc duy nhất 1 Nhóm chuyên môn; một giảng viên có thể tham gia nhiều Nhóm chuyên môn.
- **Thao tác trực tiếp của R4:** Điều phối nhóm chuyên môn (R4) trực tiếp thêm/bớt giảng viên dạy và chỉ định giảng viên chính cho các học phần thuộc nhóm mình quản lý **không cần qua luồng duyệt**.
- **Phạm vi (Scoping) chặt theo vai trò:**
  - **Giảng viên (R5):** Vào Học phần chỉ hiển thị các học phần mình tham gia giảng dạy; cả giảng viên chính lẫn phụ đều có quyền tạo đề xuất điều chỉnh ĐCCT (tuyệt đối không được tạo đề xuất Khung CTĐT hoặc PLO).
  - **Điều phối nhóm chuyên môn (R4):** Chỉ thấy nhóm chuyên môn mình điều phối, danh sách giảng viên và học phần thuộc nhóm đó.
  - **Phạm vi theo Khoa:** Tài khoản thuộc Khoa nào chỉ thấy các CTĐT thuộc Khoa đó (R1 thấy toàn trường).
- **Dữ liệu giảng viên** cần gán đúng đơn vị theo nguồn nhập, loại bản ghi rác và cán bộ nghỉ hưu, bỏ dữ liệu giả và nhập phân công từ bảng học phần – giảng viên (851 dòng của khoa CNTT).

### Đổi tên đơn vị Cấp 4 & Chuẩn hóa thuật ngữ
- Đổi `"Phòng Đào tạo"` → **`"Phòng Đào tạo và Bảo đảm chất lượng"`** (chính xác chữ **"Bảo đảm chất lượng"**, không viết "Đảm bảo").
- Trong form phê duyệt cuối (R1) và hiển thị phiên bản CTĐT:
  - Đổi **`"Số quyết định"`** → **`"Văn bản phê duyệt"`** và bỏ bắt buộc (`optional`, bỏ dấu `*`).
  - Đổi **`"Ngày ký"`** → **`"Ngày phê duyệt"`**; hiển thị Ngày phê duyệt (và văn bản phê duyệt nếu có) dưới mỗi phiên bản CTĐT.
  - Bổ sung chức năng **upload file văn bản đã được Hiệu trưởng ký duyệt** ngay tại bước phê duyệt cuối của R1 để khoa và các bên tra cứu bản có hiệu lực.

### Khối kiến thức động & Cấu hình bỏ qua Cấp 2 — Giám đốc CTĐT
- **Bảng động `KnowledgeBlock`:** Không hardcode danh mục Khối kiến thức; cho phép R1 tạo/sửa tên/quản lý (không tách Ngoại ngữ ra khỏi Giáo dục đại cương).
- **Gắn Khối kiến thức cho Học phần:** Khi tạo/sửa Học phần phải chọn **Khối kiến thức** (phân biệt rõ với *Loại học phần*: Lý thuyết/Thực hành/Đồ án). Đổi nhãn cột `"Khối"` → **`"Khối kiến thức"`** và hiện tên đầy đủ trên khung CTĐT.
- **Cấu hình duyệt Cấp 2 (R3) cho Admin/R1:**
  - Mặc định tất cả các khối/học phần đều **bắt buộc qua Cấp 2 (Giám đốc CTĐT)**.
  - Màn hình Cấu hình cho phép R1 chọn theo **Khối kiến thức** (tắt/bật nhanh nguyên khối, ví dụ tắt Cấp 2 cho Giáo dục đại cương) **và** cho phép ghi đè tick/bỏ tick riêng lẻ từng học phần ngoại lệ trong khối đó.
  - Giảng viên không tự chọn bước duyệt; `RoutingPlanner` tự áp dụng theo cấu hình.
- **Cờ "Học phần cốt lõi" (`isCore`):** Bổ sung cờ đánh dấu học phần cốt lõi phục vụ phân hệ tính điểm đánh giá PLO/CLO về sau.

### Cấu trúc Đề cương chi tiết (ĐCCT) & Thứ tự đề xuất
- Sắp xếp lại các loại đề xuất / đầu mục theo đúng thứ tự biểu mẫu ĐCCT chuẩn (Mục tiêu → CLO → Ma trận CLO–PLO → Công thức điểm...).
- 1 mã học phần chỉ nhập ĐCCT 1 lần; cố định 3 mức độ `I, T, U`; bỏ mục *Bảng thống kê buổi trực tuyến*; thêm **Mục 20: "Nội dung khác"**; không tự xây AI parse Word (sau này chỉ tích hợp API của bộ phận AI).
- **Trạng thái file nguồn (cập nhật `09/12/2026`):** Đã nhận đủ 2 file chuẩn tại `docs/uat-feedback/`:
  - `Mau DCCT 2026_He thong quan ly CTDT.docx` — Bộ khung chuẩn 20 mục ĐCCT 2026 (gồm phân bố thời gian 6 loại, bảng CLO có Kiến thức/Kỹ năng/Mức tự chủ & trách nhiệm/PI, ma trận CLO–PLO có mức đóng góp `I/T/U`, bảng Đánh giá 7 cột, Kế hoạch giảng dạy 5 cột, Tài liệu 16.1/16.2, Đạo đức khoa học, Ngày phê duyệt, Cấp phê duyệt 3 chữ ký, Mục 20 Nội dung khác; bỏ Bảng thống kê trực tuyến) và **7 Khối kiến thức chuẩn** ở Mục 8 (`Giáo dục đại cương`, `Toán và KH cơ bản`, `Kiến thức bổ trợ`, `Kiến thức Cơ sở ngành`, `Kiến thức Chuyên ngành`, `Kiến thức Chuyên ngành chuyên sâu`, `Dự án/Đồ án/Thực tập/Tốt nghiệp`).
  - `DCCT Nhap mon CNS & UDTTNT_2026.docx` — Đề cương mẫu đã điền đầy đủ để đối chiếu thực tế.

### Lịch sử điều chỉnh từng Học phần & Chọn vai trò khi đăng nhập
- **Lịch sử điều chỉnh Học phần:** Bổ sung giao diện xem toàn bộ lịch sử các lần điều chỉnh ngay tại trang chi tiết Học phần, hiển thị rõ **bản nào đang có hiệu lực**.
- **Chọn vai trò (Active Role / Role Switcher):** User có nhiều vai trò không gộp chung menu/quyền (union); khi đăng nhập chọn 1 vai trò làm việc (hoặc chuyển nhanh trên header), cả BE (session) và FE chỉ thực thi quyền & giao diện theo vai trò đang chọn.

### Gán CTĐT cho khóa mới, Ma trận Học phần–PLO, Định hướng & Cây CTĐT
- **Gán CTĐT cho khóa mới:** Thêm **bộ lọc 1 năm duy nhất (single-select)** khi gán hàng loạt CTĐT cho khóa mới để clone nhanh danh sách CTĐT năm trước (lấy bản mới nhất); không khóa cứng nếu PĐT lỡ chọn nhầm; ở màn gán khóa cho phiên bản, đổi chọn nhiều khóa sang **checkbox**. Làm sạch tên CTĐT cũ bị dính mã khóa (`K25`).
- **Bug thu hồi & bổ nhiệm lại Lãnh đạo khoa:** Do ràng buộc `@@unique([userId, roleId, scopeUnitId, validFrom])` trên `RoleAssignment` không lọc `revokedAt IS NULL`. Đổi sang partial unique index `WHERE "revokedAt" IS NULL`.
- **Ma trận Học phần – PLO:** Bỏ nhập trọng số → chuyển sang **checkbox tích chọn** (không gắn để trống/`-`); bổ sung cột **"Số tín chỉ"** ngay trên bảng ma trận.
- **Tạo định hướng mới:** Kiểm tra và sửa lỗi tính/hiển thị cảnh báo *"Lệch khai báo"* tín chỉ khi thêm định hướng mới (khung gốc giữ nguyên tổng tín chỉ bắt buộc/tự chọn, không cộng dồn lệch giữa các định hướng song song); giữ luồng PĐT tạo học phần mới tại Danh mục học phần rồi GĐ CTĐT gán vào khung & định hướng.
- **Cây Chương trình đào tạo (`CourseGraphCanvas`):** Sửa lỗi vẽ giống nhau giữa Tiên quyết và Học trước → **Tiên quyết = nét liền màu đỏ**, **Học trước = nét liền màu xanh**, **Song hành = nét đứt màu riêng** kèm chú giải rõ ràng.

### Phạm vi hệ thống, Báo cáo Excel & Hướng dẫn sử dụng
- **Biên giới hệ thống:** Xét tốt nghiệp, quản lý sinh viên và sinh viên chọn chuyên ngành thuộc hệ thống đào tạo khác; hệ thống này chỉ cung cấp **API tích hợp**. Quyết định kỹ thuật (`09/12/2026`): **ẩn** các mục Xét tốt nghiệp & Quản lý/Cổng Sinh viên khỏi sidebar/UI điều hướng chính, giữ nguyên backend API dDUT/integration và dữ liệu nền.
- **Xuất báo cáo thống kê Excel:** Bổ sung xuất Excel thống kê danh mục học phần kèm các CTĐT sử dụng và danh sách giảng viên giảng dạy (chính/phụ).
- **Tài liệu bàn giao:** Viết Tài liệu Hướng dẫn sử dụng (`docs/user-guide.md`) và Báo cáo tổng hợp thay đổi qua các giai đoạn (kèm sơ đồ & ảnh chụp màn hình).

### Kết quả xử lý đợt 2

| Mã | Hạng mục | Trạng thái |
|---|---|---|
| UAT2-01 | Đổi tên `"Phòng Đào tạo"` → `"Phòng Đào tạo và Bảo đảm chất lượng"` | ✅ Hoàn thành (09/12/2026) |
| UAT2-02 | Fix bug thu hồi & bổ nhiệm lại Lãnh đạo khoa (`RoleAssignment` partial unique index) | ✅ Hoàn thành (09/12/2026) |
| UAT2-03 | Phân công Giảng viên ↔ Học phần (N–N, chính/phụ), R4 thao tác thẳng, scoping R5/R4/Khoa | ✅ Hoàn thành (09/12/2026) |
| UAT2-04 | Chọn vai trò khi đăng nhập + Role Switcher (thực thi cả BE session & FE) | ✅ Hoàn thành (09/12/2026) |
| UAT2-05 | Bảng động Khối kiến thức + trường Khối kiến thức trên Học phần + Setting bỏ qua Cấp 2 (R3) | ✅ Hoàn thành (09/12/2026) |
| UAT2-06 | Form duyệt cuối R1: Văn bản phê duyệt (optional), Ngày phê duyệt, upload file Hiệu trưởng ký duyệt | ✅ Hoàn thành (09/12/2026) |
| UAT2-07 | Giao diện Lịch sử điều chỉnh cho từng Học phần (đánh dấu bản đang hiệu lực) | ✅ Hoàn thành (09/12/2026) |
| UAT2-08 | Sắp xếp loại đề xuất theo thứ tự ĐCCT chuẩn | ✅ Hoàn thành (09/12/2026) |
| UAT2-09 | Ma trận Học phần – PLO: checkbox thay trọng số + cột Số tín chỉ | ✅ Hoàn thành (09/12/2026) |
| UAT2-10 | Gán CTĐT cho khóa mới: lọc đơn 1 năm (single-select) + chọn nhiều khóa bằng checkbox | ✅ Hoàn thành (09/12/2026) |
| UAT2-11 | Sửa bug tính/cảnh báo lệch tín chỉ khi tạo định hướng mới + cờ Học phần cốt lõi (`isCore`) | ✅ Hoàn thành (09/12/2026) |
| UAT2-12 | Cây CTĐT: Tiên quyết nét liền màu đỏ, Học trước nét liền màu xanh, Song hành nét đứt | ✅ Hoàn thành (09/12/2026) |
| UAT2-13 | Ẩn Xét tốt nghiệp & Quản lý/Cổng Sinh viên khỏi sidebar chính (giữ API dDUT) | ✅ Hoàn thành (09/12/2026) |
| UAT2-14 | Xuất Excel thống kê học phần (CTĐT sử dụng + giảng viên giảng dạy) | ✅ Hoàn thành (09/12/2026) |
| UAT2-15 | Làm sạch dữ liệu nhập từ trường, sửa `orgUnitId` của giảng viên, loại bản ghi rác và tên giả, nhập phân công `CourseLecturer` và chuẩn hóa tên CTĐT | ✅ Hoàn thành (09/12/2026) |
| UAT2-16 | Cấu trúc ĐCCT 20 mục chuẩn (`Mau DCCT 2026`) & 7 Khối kiến thức chuẩn | ✅ Hoàn thành (09/12/2026) |
| UAT2-17 | Tài liệu Hướng dẫn sử dụng (`docs/user-guide.md`) + Báo cáo tổng hợp thay đổi có hình ảnh + Release `v1.1.0` | ✅ Hoàn thành (09/12/2026) |

### Kết quả kiểm chứng sau hoàn thiện (`09/12/2026`)
- **Backend (`source/backend`):** `tsc --noEmit` 0 lỗi · `nest build` thành công · `oxlint` 0 lỗi · **2.064 / 2.064** unit tests (223 file) PASS.
- **Frontend (`source/frontend`):** `tsc -b && vite build` 0 lỗi · `oxlint` 0 lỗi · **794 / 794** unit tests (147 file) PASS.
- **Dữ liệu thật:** 233 giảng viên chuyển về đúng 27 Đơn vị (`OrgUnit`); vô hiệu hóa 76 dòng rác/nghỉ hưu; còn đúng **22 giảng viên thật Khoa CNTT**; seed **915 phân công giảng viên** trên 373 học phần; phân loại **459/459 học phần** vào 7 Khối kiến thức chuẩn (70 học phần cốt lõi); làm sạch **102 tên phiên bản CTĐT** khỏi mã khóa.
- **Xác minh thực tế trên trình duyệt & API:** Active Role (chọn R1 → 459 HP, chuyển R5 → lọc đúng phạm vi giảng dạy), xuất Excel thống kê trả về tệp `.xlsx` hợp lệ (`200 OK`, 42.4 KB), toàn bộ ảnh chụp màn hình và sơ đồ kiến trúc lưu tại `docs/releases/assets/v1.1.0/`.
