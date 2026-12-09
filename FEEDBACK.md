# Tóm tắt góp ý nghiệp vụ Hệ thống Quản lý CTĐT

Tài liệu ghi nhận toàn bộ lịch sử góp ý nghiệp vụ qua các buổi demo/UAT với Khoa CNTT và Phòng Đào tạo và Bảo đảm chất lượng (ĐH Bách khoa – ĐH Đà Nẵng).

| Đợt | Ngày họp | Nguồn ghi nhận | Trạng thái |
|---|---|---|---|
| **Đợt 1** | **28/11/2026** | Ghi âm `Note.m4a` (62 phút) + trao đổi Zalo cùng ngày | ✅ Đã triển khai trong chu kỳ `v1.0.0` (ngành cấp 0, định hướng trong phiên bản, luồng 4 cấp có LĐ Khoa, phân quyền động, chuyển CTĐT hàng loạt) |
| **Đợt 2 (UAT)** | **04/12/2026** | 3 bản ghi âm UAT (`ĐH Bách khoa - ĐH Đà Nẵng 1/2/3.m4a`, tổng ~110 phút) + `docs/uat-feedback/scrap-note.txt` | 🔄 Đang triển khai trong nhánh `feat/uat-feedback-2026-12` (`v1.1.0`); riêng bộ khung 20 mục ĐCCT & danh mục Khối kiến thức chuẩn chờ bổ sung 2 file mẫu từ Khoa/PĐT |

---

# ĐỢT 1 — Góp ý nghiệp vụ & Trao đổi ngày 28/11/2026

Dưới đây là bản tóm tắt đầy đủ nội dung tệp ghi âm `C:/Users/Admin/Downloads/Note.m4a` (thời lượng 62 phút) và trao đổi bổ sung ngày **28/11/2026**.

---

## 1. Tổng quan buổi họp

- **Chủ đề:** Demo và góp ý hoàn thiện nghiệp vụ Hệ thống Quản lý Chương trình Đào tạo (CTĐT) & Đề cương chi tiết học phần (trường ĐH Bách khoa – ký hiệu QĐ-ĐHBK).
- **Thành phần chính:**
  - **Thầy (chủ trì kỹ thuật/kiến trúc):** Định hướng cấu trúc dữ liệu, phân quyền, luồng phê duyệt và tích hợp API giữa các hệ thống.
  - **Cô (phụ trách nghiệp vụ Đào tạo):** Góp ý chi tiết về quản lý phiên bản CTĐT, quyết định ban hành, đề cương chi tiết, chuyên ngành/định hướng và chuyển CTĐT cho sinh viên.
  - **Nhóm phát triển (Dev):** 1 bạn nam trình bày demo (phụ trách phần phân quyền; 2 thành viên khác vắng mặt do việc gia đình) và 1 bạn ngồi ghi chú để gửi lại nhóm Zalo.
  - **Đại diện bộ phận khác (cuối buổi):** Trao đổi về đào tạo Thạc sĩ/Tiến sĩ và tích hợp API quản lý lớp học phần.

---

## 2. Tóm tắt diễn biến theo nội dung chính

### A. Quản lý Đơn vị (Khoa) & Nhóm chuyên môn (00:00 – 05:00)

- **Chuẩn hóa dữ liệu đơn vị:** Dữ liệu từ bên Tổ chức Cán bộ chỉ quản lý các đơn vị hành chính nội bộ trong trường, không có các khoa/đơn vị ngoài trường. Do đó, hệ thống Đào tạo giữ danh mục quản lý riêng làm gốc và liên kết sang các phân hệ khác, nhưng cần thống nhất tên chuẩn (tránh viết tắt tùy tiện như CNTT).
- **Nhóm chuyên môn:** Mỗi khoa có mã đơn vị duy nhất (không đổi). Trong từng nhóm chuyên môn có Điều phối (có thể có nhiều điều phối) và các thành viên; admin có thể thêm thành viên, chỉ định hoặc thu hồi quyền điều phối.

### B. Quản lý CTĐT, Phiên bản & Quyết định ban hành (05:00 – 19:00)

- **Hiệu lực của các phiên bản CTĐT:** Hiện tại hệ thống hiển thị chỉ phiên bản mới nhất là "Đang áp dụng / Đang hiệu lực". Cô góp ý điều này sai nghiệp vụ vì tại một thời điểm có nhiều khóa sinh viên học song song theo các phiên bản CTĐT khác nhau (vd: K26 học bản 155 tín chỉ, K27 học bản 156 tín chỉ) nên nhiều phiên bản cùng đang có hiệu lực. Đề xuất đổi nhãn thành **"Mới nhất"**.
- **Gắn Khóa tuyển sinh & Quyết định ban hành:**
  - Một CTĐT ban hành năm 2026 có thể giữ ổn định và áp dụng cho nhiều khóa liên tiếp (K26, K27, K28...) mà không cần mỗi năm tạo mới. Nếu năm sau có điều chỉnh nhỏ (1–2 môn) thì mới tạo phiên bản mới (2.0).
  - Bổ sung thông tin ban hành: Số Quyết định (vd: `1234/QĐ-ĐHBK/2026`), Ngày ban hành (bắt buộc cho chọn ngày lùi về quá khứ để nhập dữ liệu lịch sử), Hiệu lực từ học kỳ nào, Khóa áp dụng (cho chọn nhiều khóa).
  - Hiển thị Số Quyết định/Số văn bản đi kèm với số phiên bản (1.0, 2.0) ở mọi nơi (danh sách CTĐT, màn hình gắn khóa, dòng thời gian lịch sử).

### C. Đề xuất thay đổi CTĐT, Đề cương chi tiết & Ma trận CLO–PLO (19:00 – 34:30)

- **Đổi tên trường "Số quyết định" khi đề xuất:** Cấp Khoa/Bộ môn không ban hành Quyết định (chỉ cấp Trường mới ra Quyết định) mà chỉ có Tờ trình / Giấy đề nghị. Chốt đổi nhãn trường này trong form đề xuất thành **"Số văn bản"**.
- **Chuyển vị trí nhập Khóa & Học kỳ áp dụng:** Hiện tại hệ thống để bước cuối (Phòng Đào tạo duyệt) mới chọn khóa/học kỳ áp dụng. Yêu cầu đưa ngay vào bước tạo đề xuất để người đề xuất (Khoa/Giám đốc CTĐT) khai báo rõ thay đổi áp dụng từ khóa nào, học kỳ nào; các cấp trên căn cứ vào đó để xét duyệt.
- **Nội dung cuốn CTĐT & Đề cương chi tiết học phần:**
  - CTĐT cần thể hiện đủ khung theo khối kiến thức, theo học kỳ và chuẩn đầu ra (PLO).
  - Đề cương chi tiết là phần thay đổi thường xuyên nhất: cần lưu đầy đủ nội dung (CLO, công thức điểm, tài liệu đính kèm PDF/Word...) và lưu lịch sử theo từng phiên bản/năm học.
  - Quan hệ Học phần – CTĐT: 1 mã học phần (vd: Triết học, Cơ lý thuyết) chỉ có 1 nội dung đề cương chi tiết gốc, nhưng khi dùng chung cho nhiều CTĐT sẽ ánh xạ tới các PLO khác nhau tùy CTĐT.
  - Ma trận CLO–PLO hiện còn thiếu dữ liệu và chức năng nối trực tiếp; trước mắt ưu tiên hoàn thiện quản lý học phần và quy trình điều chỉnh đề cương chi tiết.

### D. Quy trình phê duyệt nhiều cấp & Duyệt song song (34:30 – 38:35)

Thầy và Cô chốt lại 2 luồng duyệt chuẩn (bổ sung cấp Lãnh đạo Khoa đang bị thiếu):

1. **Thay đổi Học phần / Đề cương chi tiết (4 cấp duyệt):**
   > Giảng viên (khởi tạo) → Điều phối nhóm chuyên môn → Giám đốc CTĐT → Lãnh đạo Khoa → Phòng Đào tạo.
2. **Thay đổi Chương trình Đào tạo (2 cấp duyệt):**
   > Chỉ Giám đốc CTĐT (khởi tạo) → Lãnh đạo Khoa → Phòng Đào tạo.
3. **Cơ chế duyệt song song (cho học phần dùng chung nhiều CTĐT):** Nếu 1 học phần nằm trong 5 CTĐT khác nhau, đề xuất thay đổi phải gửi song song (đồng thời) đến cả 5 Giám đốc CTĐT; khi tất cả đều duyệt xong thì mới chuyển lên cấp tiếp theo.

### E. Điều chỉnh thuật ngữ giao diện (38:35 – 40:33)

- Đổi "Đồ thị học phần" (quan hệ tiên quyết/song hành) thành **"Cây chương trình đào tạo"**.
- Đổi cụm từ "Sức khỏe chương trình" (tính năng rà soát thiếu sót CLO/PLO, liên kết) sang thuật ngữ học vụ phù hợp hơn.

### F. Bài toán Chuyên ngành/Định hướng & Chuyển CTĐT sinh viên (40:33 – 57:20)

- **Chuyên ngành / Định hướng con:** Ví dụ ngành CNTT có 1 cuốn CTĐT chung nhưng đến các học kỳ cuối (vd: HK 9–10) phân nhánh thành các định hướng (An toàn thông tin, Công nghệ phần mềm, Hệ thống thông tin) dùng chung 1 quyết định ban hành. Hệ thống hiện chưa hỗ trợ cấu trúc nhánh con này (cách cũ phải nhân bản thành rất nhiều CTĐT cồng kềnh). Thầy sẽ bàn lại với nhóm để chốt cấu trúc dữ liệu tối ưu.
- **Chuyển CTĐT cho sinh viên (vd: Kỹ sư ↔ Cử nhân):**
  - Thực tế sinh viên nhập học mặc định đổ vào hệ Kỹ sư, đến cuối năm 2 có thể chuyển sang Cử nhân (2 cuốn CTĐT tồn tại song song).
  - Yêu cầu hệ thống phải: (1) Lưu đầy đủ lịch sử chuyển đổi (kể cả khi sinh viên xin quay lại CTĐT cũ); (2) Hỗ trợ chọn nhiều sinh viên chuyển hàng loạt và Import/Export danh sách bằng file Excel.

### G. Sau đại học (Thạc sĩ/Tiến sĩ), Tích hợp API & Phân quyền động (57:20 – 62:01)

- **Bổ sung trình độ đào tạo:** Thêm trình độ Thạc sĩ và Tiến sĩ vào hệ thống (hiện mới có Cử nhân, Kỹ sư).
- **Tích hợp API với hệ thống Quản lý lớp học phần:**
  - Hệ thống bên ngoài chỉ cần gọi API query dữ liệu từ hệ thống này để nhận thông tin mới nhất (không cần gọi ngược lại để sửa).
  - Khóa liên kết giữa các hệ thống phải dùng **Mã học phần**, tuyệt đối không dùng UUID nội bộ của database.
- **Phân quyền động (Dynamic Role):** Hiện tại hệ thống đang cố định 6 role cứng. Thầy yêu cầu bổ sung chức năng tạo Role mới động và cho phép tùy chọn quyền (permissions) gắn vào role đó.

---

## 3. Danh sách đầu việc cần chỉnh sửa (Action Items cho nhóm Dev)

| Nhóm | Yêu cầu chỉnh sửa chi tiết |
| --- | --- |
| **Giao diện & Thuật ngữ** | - Đổi nhãn "Đang hiệu lực" thành "Mới nhất" (hoặc cách hiển thị cho phép nhiều phiên bản cùng hiệu lực theo khóa).<br>- Đổi nhãn "Số quyết định" trong form đề xuất thành "Số văn bản".<br>- Hiển thị Số Quyết định / Số văn bản kèm theo số phiên bản ở danh sách CTĐT, màn hình gắn khóa và lịch sử phiên bản.<br>- Đổi "Đồ thị học phần" → "Cây chương trình đào tạo".<br>- Đổi thuật ngữ "Sức khỏe chương trình" sang từ học vụ phù hợp hơn. |
| **Nghiệp vụ CTĐT & Đề cương** | - Cho phép chọn ngày ban hành lùi về quá khứ để cập nhật dữ liệu cũ.<br>- Đưa trường chọn Khóa áp dụng & Học kỳ áp dụng lên ngay bước tạo đề xuất thay đổi (cả CTĐT lẫn Đề cương chi tiết).<br>- Bổ sung trình độ Thạc sĩ, Tiến sĩ.<br>- Sửa lỗi khi gắn khóa / tạo đề xuất thiếu Giám đốc CTĐT và hoàn thiện lưu lịch sử phiên bản đề cương chi tiết. |
| **Luồng phê duyệt** | - Bổ sung cấp Lãnh đạo Khoa vào cả 2 luồng duyệt (trước Phòng Đào tạo).<br>- Giới hạn chỉ Giám đốc CTĐT mới được khởi tạo đề xuất thay đổi CTĐT.<br>- Cài đặt duyệt song song ở cấp Giám đốc CTĐT đối với học phần dùng chung cho nhiều CTĐT. |
| **Chuyển CTĐT Sinh viên** | - Lưu toàn bộ lịch sử chuyển CTĐT của sinh viên.<br>- Bổ sung chuyển hàng loạt (chọn nhiều sinh viên) và Import/Export file Excel. |
| **Phân quyền & Tích hợp** | - Nâng cấp phần phân quyền hỗ trợ tạo Role mới động (Dynamic Role) thay vì fix cứng 6 role.<br>- Chuẩn hóa API đồng bộ liên hệ thống sử dụng Mã học phần (không dùng UUID nội bộ). |
| **Vấn đề chờ chốt thêm** | - Thiết kế cấu trúc quản lý Chuyên ngành / Định hướng con nằm trong 1 CTĐT (Thầy sẽ trao đổi lại với nhóm). |

---

## 4. Lịch họp tiếp theo

- **Thời gian:** Thứ Năm tuần sau (yêu cầu nhóm hoàn thiện các góp ý trên và tham gia đầy đủ thành viên).

---

## 5. Góp ý bổ sung: Ngành, chuyên ngành và định hướng CTĐT

### 5.1. Quản lý ngành

- Bổ sung **cấp 0 (level 0): Ngành**.
- **Đơn vị quản lý:** Phòng Đào tạo.

### 5.2. Đề xuất phân nhánh trong từng phiên bản CTĐT

- CTĐT có các phiên bản **1.0, 2.0, 3.0, …**.
- Đề xuất bổ sung một cấp **định hướng / chuyên ngành** bên trong mỗi phiên bản. Ví dụ: phiên bản **1.0** có các định hướng **A, B, C** để sinh viên lựa chọn.
- Khi sao chép (clone) sang phiên bản mới, sao chép cả các định hướng / chuyên ngành thuộc phiên bản đó.

### 5.3. Nội dung cần làm rõ

- Quan hệ giữa **Ngành → Chuyên ngành → CTĐT** và đề xuất **định hướng nằm trong từng phiên bản CTĐT** cần được trao đổi để thống nhất cấu trúc.
- Sinh viên có phải học bắt buộc toàn bộ học phần của chuyên ngành đã chọn hay không? Câu hỏi này **chưa được trả lời trong đoạn trao đổi bên dưới**.

## 6. Nội dung trao đổi ngày 28/11/2026

Giữ lại nội dung trao đổi để đối chiếu với các góp ý ở mục 5. Thời gian bên dưới đều thuộc ngày **28/11/2026**.

**10:02:24 — Thien Binh**

E suy nghĩ thêm chỗ này nữa nhé

**10:02:47 — Thien Binh**

Tới năm 4 thì mấy em sẽ chọn 1 trong 3 chuyên ngành: HTTT, Mạng, KHDL

**10:02:55 — Thien Binh**

3 chuyên ngành này các môn khác nhau

**10:03:05 — Thien Binh**

Hệ thống mình xử lý chỗ này chưa

**10:09:44 — Nguyễn Thanh Hiếu**

Hiện tại hệ thống chưa hỗ trợ phân nhánh chuyên ngành ạ

**10:11:15 — Thien Binh**

Uhm mình cần suy nghĩ để làm chỗ này e

**10:11:24 — Thien Binh**

Data của trường hiện cũng đang bí chỗ này

**10:12:49 — Thien Binh**

Mình đang có quản lý ngành, chuyên ngành ko e hè?

**10:12:56 — Nguyễn Thanh Hiếu**

Cho e hỏi xíu, Trong mỗi chuyên ngành, sinh viên phải học bắt buộc toàn bộ môn của chuyên ngành đó ạ?

**10:17:32 — Nguyễn Thanh Hiếu**

Hệ thống cũng chưa có quản lý ngành và chuyên ngành nha thầy. Trong SRS tụi em chỉ quản lý những module sau

- M1 — Tổ chức & Phân quyền: Đơn vị, nhóm chuyên môn, tài khoản, vai trò, quyền, ủy quyền.
- M2 — Danh mục học phần: Học phần, quan hệ tiên quyết/học trước/song hành/thay thế, nhóm tương đương.
- M3 — Chương trình đào tạo & Khung CTĐT: Thông tin CTĐT, khung theo học kỳ, nhóm tự chọn, nhập/xuất Excel & PDF.
- M4 — Chuẩn đầu ra (PLO/CLO): PLO, CLO, ma trận Học phần–PLO và CLO–PLO.
- M5 — Đề cương & Công thức điểm: Đề cương chi tiết, công thức điểm, ánh xạ Đánh giá–CLO.
- M6 — Đề xuất & Phê duyệt 3 cấp: Đề xuất thay đổi, diff, duyệt 3 cấp, thông báo/email/nhắc hạn.
- M7 — Quản lý phiên bản: Ban hành & chụp phiên bản CTĐT, so sánh phiên bản, gán phiên bản theo khóa.
- M8 — Kiểm tra & Tính toán tự động: Kiểm tra nhất quán, đồ thị tiên quyết, điều kiện đăng ký học phần, xét tốt nghiệp.
- M9 — Cổng sinh viên & API dDUT: Tra cứu tiến độ/điều kiện/tốt nghiệp cho sinh viên; REST API cho dDUT.

**10:17:33 — Nguyễn Thanh Hiếu**

- M10 — Tích hợp dữ liệu: Hồ sơ sinh viên, kết quả học tập, import Excel, đồng bộ CSDL Trường.

- M11 — Báo cáo & Kiểm định: Xuất báo cáo ma trận chuẩn đầu ra và phục vụ kiểm định.

**10:20:27 — Thien Binh**

Chà, vậy là phải quản lý thêm Ngành và chuyên ngành rồi

**10:20:51 — Thien Binh**

Vì mỗi ngành, chuyên ngành nó sẽ có các CTDT tương ứng

**10:21:26 — Nguyễn Thanh Hiếu**

Trường mình có data này trên database chưa thầy

**10:21:34 — Thien Binh**

Có rồi em

**10:21:40 — Thien Binh**

Ngay trang tuyển sinh của trường

**10:21:51 — Thien Binh**

https://tuyensinh.dut.udn.vn/

**10:22:07 — Thien Binh**

https://tuyensinh.dut.udn.vn/nganh-va-chi-tieu-tuyen-sinh

**10:42:11 — Thien Binh**

Đê mình call em nói cho nhanh nhé

---

# ĐỢT 2 (UAT) — Demo & Nghiệm thu nghiệp vụ ngày 04/12/2026

- **Ngày họp:** `04/12/2026` (metadata ghi âm `2026-12-04T07:45Z`).
- **Nguồn ghi nhận:**
  - Bản ghi 1: `Đại học Bách khoa - Đại học Đà Nẵng.m4a` (37 phút 13 giây)
  - Bản ghi 2: `Đại học Bách khoa - Đại học Đà Nẵng 2.m4a` (45 phút 43 giây)
  - Bản ghi 3: `Đại học Bách khoa - Đại học Đà Nẵng 3.m4a` (26 phút 47 giây)
  - Ghi chú nhanh: `docs/uat-feedback/scrap-note.txt`
- **Thành phần tham gia:** Thầy chủ trì (Khoa CNTT), Cô Hằng (Phòng Đào tạo và Bảo đảm chất lượng), Thầy lãnh đạo/chuyên gia tham gia góp ý về thẩm quyền phê duyệt & Cây CTĐT, nhóm phát triển demo trực tiếp trên dữ liệu thật.
- **Ngày rà soát & chốt phương án kỹ thuật:** `09/12/2026`.

## 7. Tổng hợp góp ý & lỗi phát hiện trong Đợt 2 (04/12/2026)

### 7.1. Phân công giảng dạy Học phần & Phạm vi dữ liệu theo vai trò (Bản ghi 1 `00:00–04:45`, `24:50–25:25`; Bản ghi 2 `19:10–21:30`)
- **Quan hệ Giảng viên ↔ Học phần (N–N):** Một học phần có nhiều giảng viên cùng giảng dạy (gồm **1 Giảng viên phụ trách chính** chịu trách nhiệm soạn ĐCCT và các **Giảng viên đồng giảng dạy / phụ**, kể cả giảng viên mời ngoài khoa). Một học phần chỉ thuộc duy nhất 1 Nhóm chuyên môn; một giảng viên có thể tham gia nhiều Nhóm chuyên môn.
- **Thao tác trực tiếp của R4:** Điều phối nhóm chuyên môn (R4) trực tiếp thêm/bớt giảng viên dạy và chỉ định giảng viên chính cho các học phần thuộc nhóm mình quản lý **không cần qua luồng duyệt**.
- **Phạm vi (Scoping) chặt theo vai trò:**
  - **Giảng viên (R5):** Vào Học phần chỉ hiển thị các học phần mình tham gia giảng dạy; cả giảng viên chính lẫn phụ đều có quyền tạo đề xuất điều chỉnh ĐCCT (tuyệt đối không được tạo đề xuất Khung CTĐT hoặc PLO).
  - **Điều phối nhóm chuyên môn (R4):** Chỉ thấy nhóm chuyên môn mình điều phối, danh sách giảng viên và học phần thuộc nhóm đó.
  - **Phạm vi theo Khoa:** Tài khoản thuộc Khoa nào chỉ thấy các CTĐT thuộc Khoa đó (R1 thấy toàn trường).
- **Dữ liệu giảng viên bị sai so với DB thật:** Đã phát hiện 4 nguyên nhân khiến thầy cô không nhận ra danh sách giảng viên: (1) `seed-people.ts` gán cứng `orgUnitId = Khoa CNTT` cho tất cả 332 giảng viên kể cả 306 người thuộc khoa khác/thỉnh giảng; (2) dính bản ghi rác (`10632 | Khoa CN Thông tin`, `11714 | Trưởng bộ môn CNPM`) và cán bộ nghỉ hưu (`HuuTri=1`, `MaBP=990`); (3) `seed-extra-full.ts` tạo tên giả bịa (*Phạm Văn Điện*, *Lê Hoàng Mạch*, *Nguyễn Hữu Nhúng*...); (4) chưa khai thác `DATA_GVien1/tmHocphanGV.csv` (851 dòng phân công CNTT thật) để seed giảng viên dạy học phần.

### 7.2. Đổi tên đơn vị Cấp 4 & Chuẩn hóa thuật ngữ (Bản ghi 1 `20:35–21:00`; Bản ghi 2 `07:35–13:20`)
- Đổi `"Phòng Đào tạo"` → **`"Phòng Đào tạo và Bảo đảm chất lượng"`** (chính xác chữ **"Bảo đảm chất lượng"**, không viết "Đảm bảo").
- Trong form phê duyệt cuối (R1) và hiển thị phiên bản CTĐT:
  - Đổi **`"Số quyết định"`** → **`"Văn bản phê duyệt"`** và bỏ bắt buộc (`optional`, bỏ dấu `*`).
  - Đổi **`"Ngày ký"`** → **`"Ngày phê duyệt"`**; hiển thị Ngày phê duyệt (và văn bản phê duyệt nếu có) dưới mỗi phiên bản CTĐT.
  - Bổ sung chức năng **upload file văn bản đã được Hiệu trưởng ký duyệt** ngay tại bước phê duyệt cuối của R1 để khoa và các bên tra cứu bản có hiệu lực.

### 7.3. Khối kiến thức động & Cấu hình bỏ qua Cấp 2 — Giám đốc CTĐT (Bản ghi 1 `10:00–20:45`; Bản ghi 3 `12:25–14:40`)
- **Bảng động `KnowledgeBlock`:** Không hardcode danh mục Khối kiến thức; cho phép R1 tạo/sửa tên/quản lý (không tách Ngoại ngữ ra khỏi Giáo dục đại cương).
- **Gắn Khối kiến thức cho Học phần:** Khi tạo/sửa Học phần phải chọn **Khối kiến thức** (phân biệt rõ với *Loại học phần*: Lý thuyết/Thực hành/Đồ án). Đổi nhãn cột `"Khối"` → **`"Khối kiến thức"`** và hiện tên đầy đủ trên khung CTĐT.
- **Cấu hình duyệt Cấp 2 (R3) cho Admin/R1:**
  - Mặc định tất cả các khối/học phần đều **bắt buộc qua Cấp 2 (Giám đốc CTĐT)**.
  - Màn hình Cấu hình cho phép R1 chọn theo **Khối kiến thức** (tắt/bật nhanh nguyên khối, ví dụ tắt Cấp 2 cho Giáo dục đại cương) **và** cho phép ghi đè tick/bỏ tick riêng lẻ từng học phần ngoại lệ trong khối đó.
  - Giảng viên không tự chọn bước duyệt; `RoutingPlanner` tự áp dụng theo cấu hình.
- **Cờ "Học phần cốt lõi" (`isCore`):** Bổ sung cờ đánh dấu học phần cốt lõi phục vụ phân hệ tính điểm đánh giá PLO/CLO về sau (Bản ghi 2 `44:15–45:43`).

### 7.4. Cấu trúc Đề cương chi tiết (ĐCCT) & Thứ tự đề xuất (Bản ghi 1 `05:45–06:35`, `33:00–37:13`; Bản ghi 2 `00:00–04:45`)
- Sắp xếp lại các loại đề xuất / đầu mục theo đúng thứ tự biểu mẫu ĐCCT chuẩn (Mục tiêu → CLO → Ma trận CLO–PLO → Công thức điểm...).
- 1 mã học phần chỉ nhập ĐCCT 1 lần; cố định 3 mức độ `I, T, U`; bỏ mục *Bảng thống kê buổi trực tuyến*; thêm **Mục 20: "Nội dung khác"**; không tự xây AI parse Word (sau này chỉ tích hợp API của bộ phận AI).
- **Trạng thái file nguồn (cập nhật `09/12/2026`):** Đã nhận đủ 2 file chuẩn tại `docs/uat-feedback/`:
  - `Mau DCCT 2026_He thong quan ly CTDT.docx` — Bộ khung chuẩn 20 mục ĐCCT 2026 (gồm phân bố thời gian 6 loại, bảng CLO có Kiến thức/Kỹ năng/Mức tự chủ & trách nhiệm/PI, ma trận CLO–PLO có mức đóng góp `I/T/U`, bảng Đánh giá 7 cột, Kế hoạch giảng dạy 5 cột, Tài liệu 16.1/16.2, Đạo đức khoa học, Ngày phê duyệt, Cấp phê duyệt 3 chữ ký, Mục 20 Nội dung khác; bỏ Bảng thống kê trực tuyến) và **7 Khối kiến thức chuẩn** ở Mục 8 (`Giáo dục đại cương`, `Toán và KH cơ bản`, `Kiến thức bổ trợ`, `Kiến thức Cơ sở ngành`, `Kiến thức Chuyên ngành`, `Kiến thức Chuyên ngành chuyên sâu`, `Dự án/Đồ án/Thực tập/Tốt nghiệp`).
  - `DCCT Nhap mon CNS & UDTTNT_2026.docx` — Đề cương mẫu đã điền đầy đủ để đối chiếu thực tế.

### 7.5. Lịch sử điều chỉnh từng Học phần & Chọn vai trò khi đăng nhập (Bản ghi 2 `13:20–19:10`)
- **Lịch sử điều chỉnh Học phần:** Bổ sung giao diện xem toàn bộ lịch sử các lần điều chỉnh ngay tại trang chi tiết Học phần, hiển thị rõ **bản nào đang có hiệu lực**.
- **Chọn vai trò (Active Role / Role Switcher):** User có nhiều vai trò không gộp chung menu/quyền (union); khi đăng nhập chọn 1 vai trò làm việc (hoặc chuyển nhanh trên header), cả BE (session) và FE chỉ thực thi quyền & giao diện theo vai trò đang chọn.

### 7.6. Gán CTĐT cho khóa mới, Ma trận Học phần–PLO, Định hướng & Cây CTĐT (Bản ghi 2 `22:15–32:20`, `40:45–44:15`; Bản ghi 3 `07:40–24:50`)
- **Gán CTĐT cho khóa mới:** Thêm **bộ lọc 1 năm duy nhất (single-select)** khi gán hàng loạt CTĐT cho khóa mới để clone nhanh danh sách CTĐT năm trước (lấy bản mới nhất); không khóa cứng nếu PĐT lỡ chọn nhầm; ở màn gán khóa cho phiên bản, đổi chọn nhiều khóa sang **checkbox**. Làm sạch tên CTĐT cũ bị dính mã khóa (`K25`).
- **Bug thu hồi & bổ nhiệm lại Lãnh đạo khoa (Bản ghi 2 `37:15–38:00`):** Do ràng buộc `@@unique([userId, roleId, scopeUnitId, validFrom])` trên `RoleAssignment` không lọc `revokedAt IS NULL`. Đổi sang partial unique index `WHERE "revokedAt" IS NULL`.
- **Ma trận Học phần – PLO:** Bỏ nhập trọng số → chuyển sang **checkbox tích chọn** (không gắn để trống/`-`); bổ sung cột **"Số tín chỉ"** ngay trên bảng ma trận.
- **Tạo định hướng mới (Bản ghi 3 `09:50–20:00`):** Kiểm tra và sửa lỗi tính/hiển thị cảnh báo *"Lệch khai báo"* tín chỉ khi thêm định hướng mới (khung gốc giữ nguyên tổng tín chỉ bắt buộc/tự chọn, không cộng dồn lệch giữa các định hướng song song); giữ luồng PĐT tạo học phần mới tại Danh mục học phần rồi GĐ CTĐT gán vào khung & định hướng.
- **Cây Chương trình đào tạo (`CourseGraphCanvas`):** Sửa lỗi vẽ giống nhau giữa Tiên quyết và Học trước → **Tiên quyết = nét liền màu đỏ**, **Học trước = nét liền màu xanh**, **Song hành = nét đứt màu riêng** kèm chú giải rõ ràng.

### 7.7. Phạm vi hệ thống, Báo cáo Excel & Hướng dẫn sử dụng (Bản ghi 2 `32:45–35:30`; Bản ghi 3 `01:28–03:30`, `16:08`)
- **Biên giới hệ thống:** Xét tốt nghiệp, quản lý sinh viên và sinh viên chọn chuyên ngành thuộc hệ thống đào tạo khác; hệ thống này chỉ cung cấp **API tích hợp**. Quyết định kỹ thuật (`09/12/2026`): **ẩn** các mục Xét tốt nghiệp & Quản lý/Cổng Sinh viên khỏi sidebar/UI điều hướng chính, giữ nguyên backend API dDUT/integration và dữ liệu nền.
- **Xuất báo cáo thống kê Excel:** Bổ sung xuất Excel thống kê danh mục học phần kèm các CTĐT sử dụng và danh sách giảng viên giảng dạy (chính/phụ).
- **Tài liệu bàn giao:** Viết Tài liệu Hướng dẫn sử dụng (`docs/user-guide.md`) và Báo cáo tổng hợp thay đổi qua các giai đoạn (kèm sơ đồ & ảnh chụp màn hình).

## 8. Bảng theo dõi Action Items Đợt 2 (04/12/2026)

| Mã | Hạng mục | Nguồn | Trạng thái |
|---|---|---|---|
| UAT2-01 | Đổi tên `"Phòng Đào tạo"` → `"Phòng Đào tạo và Bảo đảm chất lượng"` | Note #4, Rec 1 | ✅ Hoàn thành (09/12/2026) |
| UAT2-02 | Fix bug thu hồi & bổ nhiệm lại Lãnh đạo khoa (`RoleAssignment` partial unique index) | Note #10, Rec 2 | ✅ Hoàn thành (09/12/2026) |
| UAT2-03 | Phân công Giảng viên ↔ Học phần (N–N, chính/phụ), R4 thao tác thẳng, scoping R5/R4/Khoa | Note #1, Rec 1 & 2 | ✅ Hoàn thành (09/12/2026) |
| UAT2-04 | Chọn vai trò khi đăng nhập + Role Switcher (thực thi cả BE session & FE) | Note #8, Rec 2 | ✅ Hoàn thành (09/12/2026) |
| UAT2-05 | Bảng động Khối kiến thức + trường Khối kiến thức trên Học phần + Setting bỏ qua Cấp 2 (R3) | Note #3, #3.5, #12, Rec 1 & 3 | ✅ Hoàn thành (09/12/2026) |
| UAT2-06 | Form duyệt cuối R1: Văn bản phê duyệt (optional), Ngày phê duyệt, upload file Hiệu trưởng ký duyệt | Note #6, Rec 2 | ✅ Hoàn thành (09/12/2026) |
| UAT2-07 | Giao diện Lịch sử điều chỉnh cho từng Học phần (đánh dấu bản đang hiệu lực) | Note #7, Rec 2 | ✅ Hoàn thành (09/12/2026) |
| UAT2-08 | Sắp xếp loại đề xuất theo thứ tự ĐCCT chuẩn | Note #2, Rec 1 | ✅ Hoàn thành (09/12/2026) |
| UAT2-09 | Ma trận Học phần – PLO: checkbox thay trọng số + cột Số tín chỉ | Note #11, Rec 2 | ✅ Hoàn thành (09/12/2026) |
| UAT2-10 | Gán CTĐT cho khóa mới: lọc đơn 1 năm (single-select) + chọn nhiều khóa bằng checkbox | Note #9, Rec 2 & 3 | ✅ Hoàn thành (09/12/2026) |
| UAT2-11 | Sửa bug tính/cảnh báo lệch tín chỉ khi tạo định hướng mới + cờ Học phần cốt lõi (`isCore`) | Note #13, Rec 2 & 3 | ✅ Hoàn thành (09/12/2026) |
| UAT2-12 | Cây CTĐT: Tiên quyết nét liền màu đỏ, Học trước nét liền màu xanh, Song hành nét đứt | Note #14, Rec 3 | ✅ Hoàn thành (09/12/2026) |
| UAT2-13 | Ẩn Xét tốt nghiệp & Quản lý/Cổng Sinh viên khỏi sidebar chính (giữ API dDUT) | Rec 2 | ✅ Hoàn thành (09/12/2026) |
| UAT2-14 | Xuất Excel thống kê học phần (CTĐT sử dụng + giảng viên giảng dạy) | Rec 3 | ✅ Hoàn thành (09/12/2026) |
| UAT2-15 | Dọn dữ liệu thật từ `D:/dut-mirror` (sửa `orgUnitId` GV, bỏ rác/tên giả, seed `CourseLecturer`, làm sạch tên CTĐT) | Rec 1 & 2 | ✅ Hoàn thành (09/12/2026) |
| UAT2-16 | Cấu trúc ĐCCT 20 mục chuẩn (`Mau DCCT 2026`) & 7 Khối kiến thức chuẩn | Note #5, Rec 1 & 2 | ✅ Hoàn thành (09/12/2026) |
| UAT2-17 | Tài liệu Hướng dẫn sử dụng (`docs/user-guide.md`) + Báo cáo tổng hợp thay đổi có hình ảnh + Release `v1.1.0` | Rec 3 & User | ✅ Hoàn thành (09/12/2026) |

### 8.1. Kết quả kiểm chứng sau hoàn thiện (`09/12/2026`)
- **Backend (`source/backend`):** `tsc --noEmit` 0 lỗi · `nest build` thành công · `oxlint` 0 lỗi · **2.064 / 2.064** unit tests (223 file) PASS.
- **Frontend (`source/frontend`):** `tsc -b && vite build` 0 lỗi · `oxlint` 0 lỗi · **794 / 794** unit tests (147 file) PASS.
- **Dữ liệu thật `ctdt_real` (từ `D:\dut-mirror`):** 233 giảng viên chuyển về đúng 27 Đơn vị (`OrgUnit`); vô hiệu hóa 76 dòng rác/nghỉ hưu; còn đúng **22 giảng viên thật Khoa CNTT**; seed **915 phân công giảng viên** trên 373 học phần; phân loại **459/459 học phần** vào 7 Khối kiến thức chuẩn (70 học phần cốt lõi); làm sạch **102 tên phiên bản CTĐT** khỏi mã khóa.
- **Xác minh thực tế trên trình duyệt & API:** Active Role (`demo` chọn R1 → 459 HP, chuyển R5 → lọc đúng phạm vi giảng dạy), xuất Excel thống kê trả về tệp `.xlsx` hợp lệ (`200 OK`, 42.4 KB), toàn bộ ảnh chụp màn hình và sơ đồ kiến trúc lưu tại `docs/releases/assets/v1.1.0/`.
