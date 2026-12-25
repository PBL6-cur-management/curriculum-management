**ĐẠI HỌC ĐÀ NẴNG**

**TRƯỜNG ĐẠI HỌC BÁCH KHOA**

**KHOA CÔNG NGHỆ THÔNG TIN**

<p align="center"><img src="PBL6-Bao-cao-moi-images/logo.png" width="90" alt="Logo khoa"></p>

**BÁO CÁO ĐỒ ÁN PBL6**

**DỰ ÁN CHUYÊN NGÀNH CÔNG NGHỆ PHẦN MỀM**

**Đề tài:**

**HỆ THỐNG QUẢN LÝ CHƯƠNG TRÌNH ĐÀO TẠO**

**SINH VIÊN THỰC HIỆN**

**1. Nguyễn Thanh Hiếu – 102230239 (23T\_DT2)**

**2. Nguyễn Mạnh Kiên – 102230248 (23T\_DT2)**

**3. Nguyễn Văn Tiến – 102230271 (23T\_DT2)**

**4. Homnabounlath Hutsany – 102230407 (23T\_DT4)**

**GIẢNG VIÊN HƯỚNG DẪN:** TS. Đặng Thiên Bình<br>ThS. Nguyễn Thế Xuân Ly

**Đà Nẵng, 12/2026**

## MỤC LỤC

- DANH SÁCH HÌNH VẼ
- DANH SÁCH BẢNG BIỂU
- DANH SÁCH CÁC TỪ VIẾT TẮT
- MỞ ĐẦU
  - 1\. Lý do chọn đề tài
  - 2\. Mục tiêu của đề tài
  - 3\. Đối tượng và phạm vi thực hiện
  - 4\. Cấu trúc báo cáo
- CHƯƠNG 1. CƠ SỞ LÝ THUYẾT
  - 1.1. Quản lý chương trình đào tạo theo chuẩn đầu ra OBE
    - 1.1.1. Cấu trúc CTĐT, khối kiến thức và chuẩn đầu ra PLO – CLO
    - 1.1.2. Cấu trúc Đề cương chi tiết 20 mục và quản lý phiên bản
  - 1.2. Cơ sở kiến trúc phần mềm, xác thực và công nghệ sử dụng
    - 1.2.1. Kiến trúc Modular Monolith và Feature-based SPA
    - 1.2.2. Xác thực Session Cookie và phân quyền RBAC ba tầng
    - 1.2.3. Tổng hợp Tech Stack sử dụng
- CHƯƠNG 2. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG
  - 2.1. Khảo sát hiện trạng và phân tích yêu cầu
    - 2.1.1. Mô hình năm vai trò cán bộ và cơ chế Active Role
    - 2.1.2. Đặc tả yêu cầu chức năng và phi chức năng
  - 2.2. Thiết kế kiến trúc tổng thể, tổ chức Module và cấu trúc thư mục
    - 2.2.1. Sơ đồ ngữ cảnh và kiến trúc Container
    - 2.2.2. Tổ chức Module và cấu trúc thư mục theo kiến trúc
    - 2.2.3. Thiết kế kiến trúc triển khai và mở rộng tải trên Oracle Cloud
  - 2.3. Thiết kế luồng nghiệp vụ và trạng thái
    - 2.3.1. Sơ đồ Use Case theo năm vai trò cán bộ
    - 2.3.2. Sơ đồ tuần tự quy trình đề xuất và phê duyệt bốn cấp
    - 2.3.3. Luồng trạng thái phiên bản CTĐT và đề xuất thay đổi
  - 2.4. Thiết kế cơ sở dữ liệu
    - 2.4.1. Sơ đồ thực thể – quan hệ ERD
    - 2.4.2. Phân nhóm 53 bảng và đặc tả thiết kế các bảng trọng yếu
  - 2.5. Thiết kế giao diện Web
- CHƯƠNG 3. TRIỂN KHAI VÀ ĐÁNH GIÁ KẾT QUẢ
  - 3.1. Phân công công việc và quy trình phát triển
    - 3.1.1. Phân công nhiệm vụ các thành viên
    - 3.1.2. Quy mô mã nguồn đã triển khai
  - 3.2. Triển khai hệ thống Web quản lý chương trình đào tạo
    - 3.2.1. Chuyển đổi Active Role và phân tách phạm vi dữ liệu
    - 3.2.2. Quản lý Khối kiến thức động, Học phần và ĐCCT 20 mục
    - 3.2.3. Ma trận Học phần – PLO và Cây chương trình đào tạo
    - 3.2.4. Phê duyệt cuối R1 và gán phiên bản hàng loạt theo khóa
    - 3.2.5. Các cập nhật mới nhất ở bản v2.0.0 và v2.1.
  - 3.3. Triển khai vận hành và pipeline CI/CD
    - 3.3.1. Pipeline CI/CD, đồng bộ Pool và Auto-Rollback
    - 3.3.2. Bảo mật container và sao lưu phục hồi
  - 3.4. Kiểm thử hệ thống và kết quả nghiệm thu UAT
    - 3.4.1. Kết quả kiểm thử tự động, hiệu năng và kiểm thử tải
    - 3.4.2. Kiểm chứng phân quyền trên 4 tài khoản thực tế và 2 đợt UAT
- KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN
  - 1\. Kết luận
  - 2\. Hạn chế và hướng phát triển
- TÀI LIỆU THAM KHẢO
- PHỤ LỤC
  - Phụ lục A. Tổng hợp 17 hạng mục cải tiến sau UAT Đợt
  - Phụ lục B. Danh mục nhóm REST API chính

DANH SÁCH HÌNH VẼ

- Hình 1. Tổng quan các phân hệ nghiệp vụ trong Hệ thống Quản lý Chương trình đào tạo
- Hình 2. Luồng xác thực Session Cookie và phân quyền RBAC ba tầng
- Hình 3. Sơ đồ ngữ cảnh hệ thống Quản lý Chương trình đào tạo (C4 Context)
- Hình 4. Sơ đồ kiến trúc Container bên trong hệ thống (C4 Container)
- Hình 5. Kiến trúc phân tầng và tổ chức Module của Backend và Frontend Web
- Hình 6. Kiến trúc triển khai mở rộng tải trên Oracle Cloud với Load Balancer và Instance Pool
- Hình 7. Sơ đồ Use Case tổng quan theo năm vai trò R1–R
- Hình 8. Sơ đồ tuần tự quy trình đề xuất và phê duyệt đa cấp
- Hình 9. Sơ đồ trạng thái của phiên bản CTĐT và đề xuất thay đổi
- Hình 10. Sơ đồ ERD Cụm 1: Tổ chức, Học phần, Phân công giảng viên, ĐCCT 20 mục và CTĐT – PLO/CLO
- Hình 11. Sơ đồ ERD Cụm 2: Đề xuất – Phê duyệt đa cấp, Gán khóa và Tích hợp dDUT
- Hình 12. Bộ chuyển đổi vai trò làm việc trực tiếp trên thanh Sidebar cho cán bộ kiêm nhiệm
- Hình 13. Danh sách học phần lọc chặt theo phân công giảng dạy đối với tài khoản Giảng viên R
- Hình 14. Danh sách CTĐT lọc riêng theo Khoa đối với Ban lãnh đạo Khoa Điện tử và TTNT
- Hình 15. Trang quản lý bảy khối kiến thức chuẩn và cấu hình quy tắc miễn duyệt Cấp
- Hình 16. Danh mục học phần Khoa CNTT hiển thị Khối kiến thức, nhãn Cốt lõi và nút Xuất Excel
- Hình 17. Chi tiết học phần với bảng giảng viên chính/phụ và ĐCCT nhúng trực tiếp
- Hình 18. Đề cương chi tiết học phần chuẩn hóa 20 mục năm
- Hình 19. Mục 12 ĐCCT hiển thị ma trận CLO – PLO theo chương trình đào tạo được chọn
- Hình 20. Ma trận Học phần – PLO dạng ô đánh dấu checkbox kèm cột Số tín chỉ
- Hình 21. Cây CTĐT tự cuộn sang HK8–HK10 làm nổi bật hai mũi tên đỏ Tiên quyết trên CNTT-KS-CNPM
- Hình 22. Màn hình Quy trình phê duyệt mô tả luồng bốn cấp và nhánh miễn duyệt Cấp
- Hình 23. Màn hình Phê duyệt cuối R1 hỗ trợ tải lên trực tiếp văn bản Hiệu trưởng ký duyệt
- Hình 24. Hộp thoại áp dụng nhanh CTĐT hiện hành cho khóa tuyển sinh mới theo bộ lọc một năm
- Hình 25. Phê duyệt cuối kèm danh sách CTĐT bị ảnh hưởng và kết quả kiểm tra trước ban hành
- Hình 26. Hộp thoại Đổi học kỳ hiệu lực với bảng so sánh trước – sau và cảnh báo rủi ro
- Hình 27. ĐCCT đã duyệt chờ hiệu lực được tách riêng khỏi bản đang ban hành
- Hình 28. Lịch gán phiên bản theo khóa với thao tác Vô hiệu hóa và Khôi phục
- Hình 29. Hộp thoại Gán phiên bản phát hiện lịch trùng và cảnh báo phiên bản lịch sử
- Hình 30. Sơ đồ quan hệ học phần trên trang Chi tiết học phần Lập trình mạng
- Hình 31. Pipeline CI/CD tự động qua GitHub Actions, đồng bộ Pool và Auto-Rollback

DANH SÁCH BẢNG BIỂU

- Bảng 1. Bốn nhóm nội dung trong Mẫu Đề cương chi tiết 20 mục năm
- Bảng 2. So sánh kiến trúc Modular Monolith và Microservices cho dự án
- Bảng 3. So sánh xác thực Session Cookie và JWT Stateless
- Bảng 4. Tổng hợp Tech Stack và thư viện chính của hệ thống
- Bảng 5. Phân quyền và phạm vi tài nguyên theo năm vai trò cán bộ trong hệ thống
- Bảng 6. Tổng hợp tám nhóm yêu cầu chức năng chính của hệ thống
- Bảng 7. Các thành phần trong kiến trúc triển khai mở rộng tải trên Oracle Cloud
- Bảng 8. Phân bố 53 bảng cơ sở dữ liệu theo năm cụm nghiệp vụ
- Bảng 9. Thiết kế chi tiết cột dữ liệu của các bảng trọng yếu trong hệ thống
- Bảng 10. Phân công nhiệm vụ thực hiện đồ án của nhóm sinh viên
- Bảng 11. Thống kê quy mô mã nguồn và dữ liệu thực tế của hệ thống
- Bảng 12. Các thay đổi nghiệp vụ chính trong bản v2.0.0 và v2.1.
- Bảng 13. Các script triển khai và đồng bộ phiên bản giữa VM1 và Instance Pool
- Bảng 14. Tổng hợp kết quả kiểm thử tự động trên toàn bộ hệ thống
- Bảng 15. Kết quả kiểm chứng phân quyền và phạm vi trên bốn tài khoản đại diện
- Bảng 16. Tổng hợp 17 hạng mục phản hồi UAT Đợt 2 đã hoàn thiện
- Bảng 17. Tổng hợp các nhóm REST API của hệ thống (246 endpoint)

DANH SÁCH CÁC TỪ VIẾT TẮT

| Từ viết tắt | Nguyên nghĩa / Tên đầy đủ | Giải thích |
| --- | --- | --- |
| API | Application Programming Interface | Giao diện lập trình kết nối các thành phần phần mềm |
| AUN-QA | ASEAN University Network – Quality Assurance | Bộ tiêu chuẩn kiểm định chất lượng đại học Đông Nam Á |
| BĐCL | Bảo đảm chất lượng | Công tác kiểm định và bảo đảm chất lượng đào tạo |
| CI/CD | Continuous Integration / Continuous Delivery | Tích hợp và triển khai mã nguồn tự động |
| CLO | Course Learning Outcome | Chuẩn đầu ra của từng học phần |
| CSDL | Cơ sở dữ liệu | Cơ sở dữ liệu quan hệ lưu trữ thông tin hệ thống |
| CSRF | Cross-Site Request Forgery | Tấn công giả mạo request từ trang web khác |
| CTĐT | Chương trình đào tạo | Khung chương trình đào tạo theo ngành và bậc học |
| ĐCCT | Đề cương chi tiết | Tài liệu mô tả nội dung, chuẩn đầu ra và cách đánh giá học phần |
| ĐHBK | Đại học Bách khoa | Trường Đại học Bách khoa – Đại học Đà Nẵng |
| dDUT | Digital DUT | Hệ thống cổng sinh viên của Trường ĐHBK Đà Nẵng, đọc dữ liệu CTĐT qua API |
| DTO | Data Transfer Object | Đối tượng đóng gói dữ liệu truyền qua API |
| E2E | End-to-End Testing | Kiểm thử luồng nghiệp vụ đầu cuối trên trình duyệt thật |
| ERD | Entity Relationship Diagram | Sơ đồ thực thể – quan hệ của cơ sở dữ liệu |
| GDĐC | Giáo dục đại cương | Khối kiến thức giáo dục đại cương |
| GV / HP | Giảng viên / Học phần | Giảng viên giảng dạy và học phần trong CTĐT |
| JWT | JSON Web Token | Chuỗi token xác thực stateless gửi qua HTTP header |
| NCM | Nhóm chuyên môn | Đơn vị chuyên môn phụ trách cụm học phần cùng lĩnh vực |
| OBE | Outcome-Based Education | Giáo dục theo chuẩn đầu ra |
| OCI | Oracle Cloud Infrastructure | Hạ tầng đám mây dùng để triển khai hệ thống |
| ORM | Object-Relational Mapping | Thư viện ánh xạ dữ liệu giữa mã nguồn và CSDL |
| PK / FK | Primary Key / Foreign Key | Khóa chính và khóa ngoại trong bảng CSDL |
| PLO | Program Learning Outcome | Chuẩn đầu ra của chương trình đào tạo |
| RBAC | Role-Based Access Control | Phân quyền truy cập theo vai trò và phạm vi đơn vị |
| REST / SPA | Representational State Transfer / Single-Page App | Chuẩn gọi API REST và ứng dụng web trang đơn |
| SSO / TLS | Single Sign-On / Transport Layer Security | Đăng nhập một lần và giao thức mã hóa HTTPS |
| UAT / VU | User Acceptance Testing / Virtual User | Kiểm thử nghiệm thu người dùng và người dùng ảo trong k6 |
| WCAG | Web Content Accessibility Guidelines | Tiêu chuẩn khả năng tiếp cận và độ tương phản giao diện |

## MỞ ĐẦU

### 1. Lý do chọn đề tài

Tại Trường Đại học Bách khoa – Đại học Đà Nẵng, các khoa phải rà soát và cập nhật chương trình đào tạo cùng đề cương chi tiết theo chu kỳ hai năm hoặc mỗi đợt kiểm định AUN-QA và báo cáo Bộ Giáo dục và Đào tạo. Hiện nay, phần lớn khung chương trình, ma trận chuẩn đầu ra và đề cương vẫn lưu rời rạc trong từng file Word, Excel ở máy cá nhân của giảng viên hoặc nhóm chuyên môn. Cách làm thủ công này rất dễ lệch tổng tín chỉ giữa các học kỳ, khó phát hiện vòng lặp điều kiện tiên quyết – học trước và tốn nhiều công sức khi cần tổng hợp số liệu kiểm định.

Khó khăn lớn hơn nằm ở khâu đề xuất và phê duyệt thay đổi. Nhiều học phần dùng chung như Cơ sở dữ liệu hay Công nghệ phần mềm xuất hiện ở hàng chục chương trình đào tạo khác nhau. Mỗi lần giảng viên xin sửa nội dung đề cương, chuẩn đầu ra CLO hay tỷ trọng điểm, quy trình phải qua đủ các cấp có thẩm quyền gồm Điều phối nhóm chuyên môn, Giám đốc các chương trình bị ảnh hưởng, Ban lãnh đạo khoa và Phòng Đào tạo và Bảo đảm chất lượng. Trong suốt thời gian chờ duyệt, bản đang ban hành vẫn phải giữ nguyên để sinh viên và các đơn vị không đọc nhầm dữ liệu đang sửa dở.

Ngoài ra, thông tin về khung chương trình theo khóa tuyển sinh, đề cương mới nhất và điều kiện học phần vẫn còn rải rác trên nhiều kênh, nên các hệ thống khác của Trường như dDUT khó lấy được dữ liệu thống nhất. Xuất phát từ thực tế đó, nhóm xây dựng Hệ thống Quản lý Chương trình đào tạo trên nền tảng Web, gom toàn bộ quy trình từ soạn thảo, duyệt nhiều cấp, quản lý phiên bản đến tra cứu về một hệ thống thống nhất.

### 2. Mục tiêu của đề tài

Đề tài hướng đến bốn mục tiêu chính:

- Chuẩn hóa dữ liệu đào tạo của Nhà trường trên CSDL quan hệ, gồm ngành đào tạo, chương trình đào tạo, học phần, đề cương chi tiết theo mẫu 20 mục năm 2026, ma trận PLO – CLO, điều kiện học phần và phân công giảng dạy.
- Xây dựng quy trình đề xuất – phê duyệt bốn cấp tách riêng bản nháp khi chỉnh sửa để không làm hỏng dữ liệu đang dùng. Quy trình hỗ trợ duyệt song song nhiều Giám đốc CTĐT, miễn duyệt Cấp 2 với khối Giáo dục đại cương, ủy quyền duyệt khi vắng mặt và lưu phiên bản theo snapshot không ghi đè bản cũ.
- Cài đặt cơ chế phân quyền RBAC ba tầng cho năm vai trò cán bộ gồm Phòng Đào tạo và Bảo đảm chất lượng, Ban lãnh đạo khoa, Giám đốc CTĐT, Điều phối nhóm chuyên môn và Giảng viên, hỗ trợ cán bộ kiêm nhiệm đổi vai trò làm việc ngay trên giao diện.
- Cung cấp nhóm REST API chỉ đọc /api/v1 để hệ thống dDUT của Trường lấy dữ liệu CTĐT, học phần và đề cương; triển khai hoàn chỉnh lên máy chủ OCI có HTTPS và pipeline CI/CD tự động.

### 3. Đối tượng và phạm vi thực hiện

Hệ thống phục vụ năm nhóm người dùng tại Trường Đại học Bách khoa Đà Nẵng. Phòng Đào tạo và Bảo đảm chất lượng quản lý danh mục toàn trường và duyệt ban hành cuối cùng; Ban lãnh đạo khoa xét duyệt trong phạm vi Khoa; Giám đốc CTĐT quản lý khung chương trình và chuẩn đầu ra; Điều phối nhóm chuyên môn phụ trách học phần và phân công giảng viên; còn Giảng viên biên soạn đề cương và gửi đề xuất chỉnh sửa. Dữ liệu đã ban hành được cung cấp cho hệ thống dDUT của Trường qua API.

Về phạm vi kỹ thuật, sản phẩm gồm Backend NestJS dùng PostgreSQL 18 và Redis 8 cùng giao diện Web React phục vụ quản lý nội bộ và tra cứu. Hệ thống không quản lý hồ sơ sinh viên, bảng điểm hay xét tốt nghiệp, và không thay thế phần mềm xếp thời khóa biểu, nhập điểm hay thu học phí của Trường.

### 4. Cấu trúc báo cáo

Ngoài phần mở đầu, kết luận, tài liệu tham khảo và phụ lục, báo cáo gồm ba chương chính:

- **Chương 1. Cơ sở lý thuyết:** Trình bày mô hình OBE, cấu trúc ĐCCT 20 mục năm 2026, kiến trúc Modular Monolith, Feature-based SPA, xác thực session cookie, phân quyền RBAC và Tech Stack của dự án.
- **Chương 2. Phân tích và thiết kế hệ thống:** Phân tích yêu cầu nghiệp vụ, kiến trúc C4, tổ chức module, luồng phê duyệt bốn cấp, sơ đồ trạng thái, ERD và thiết kế các bảng CSDL.
- **Chương 3. Triển khai và đánh giá kết quả:** Trình bày phân công nhóm, kết quả xây dựng hệ thống Web, các cập nhật mới nhất, triển khai trên OCI, CI/CD, kiểm thử tự động và hai đợt UAT.

## CHƯƠNG 1. CƠ SỞ LÝ THUYẾT

### 1.1. Quản lý chương trình đào tạo theo chuẩn đầu ra OBE

Tại Trường Đại học Bách khoa – Đại học Đà Nẵng, việc xây dựng và rà soát chương trình đào tạo được thực hiện theo mô hình giáo dục theo chuẩn đầu ra OBE, đáp ứng tiêu chuẩn kiểm định AUN-QA [3] và yêu cầu công khai trên cổng chuẩn đầu ra của Nhà trường [2]. Điểm cốt lõi của mô hình này là khung học phần, đề cương chi tiết và các thành phần đánh giá phải gắn kết với nhau, giúp đối chiếu ngược từ kết quả từng môn học về năng lực đầu ra của sinh viên khi tốt nghiệp.

#### 1.1.1. Cấu trúc CTĐT, khối kiến thức và chuẩn đầu ra PLO – CLO

Một ngành đào tạo có thể gồm nhiều chương trình khác nhau theo bậc Cử nhân, Kỹ sư hoặc chương trình Chất lượng cao. Mỗi chương trình được quản lý theo từng phiên bản cố định gắn với khóa tuyển sinh. Bên trong một phiên bản, các học phần được chia vào bảy khối kiến thức, sắp xếp theo học kỳ kế hoạch và có thể tách nhánh chuyên ngành ở năm ba, năm tư. Giữa các học phần có ba loại điều kiện ràng buộc: Tiên quyết là phải thi đạt mới được đăng ký, Học trước chỉ cần đã học qua, còn Song hành cho phép đăng ký cùng học kỳ hoặc học trước.

Về chuẩn đầu ra, mức đóng góp I (giới thiệu), T (giảng dạy) và U (vận dụng) được gán trên ánh xạ Học phần – PLO, còn mỗi học phần có danh sách CLO theo bậc nhận thức Bloom ánh xạ sang các PLO tương ứng. Từng thành phần đánh giá như chuyên cần, bài tập, thực hành, giữa kỳ hay cuối kỳ cũng gắn thẳng vào các CLO. Toàn cảnh sáu phân hệ nghiệp vụ mà hệ thống quản lý được tóm gọn ở Hình 1.

![Hình 1. Tổng quan các phân hệ nghiệp vụ trong Hệ thống Quản lý Chương trình đào tạo](PBL6-Bao-cao-moi-images/hinh-01.png)

***Hình 1.** Tổng quan các phân hệ nghiệp vụ trong Hệ thống Quản lý Chương trình đào tạo*

#### 1.1.2. Cấu trúc Đề cương chi tiết 20 mục và quản lý phiên bản

Theo biểu mẫu Đề cương chi tiết học phần năm 2026 của Nhà trường [1], mỗi đề cương gồm 20 mục chuẩn hóa chia thành bốn nhóm nội dung chính như Bảng 1. Về quản lý phiên bản (versioning), các bản chương trình và đề cương đã ban hành sẽ được khóa lại dưới dạng snapshot, không cho phép ghi đè trực tiếp. Khi cần điều chỉnh, người dùng phải tạo bản nháp (working copy) gắn với đề xuất phê duyệt; chỉ khi duyệt xong ở cấp cuối thì hệ thống mới sinh phiên bản mới, giữ nguyên dữ liệu cũ để sinh viên các khóa trước vẫn tra cứu đúng quy định của khóa mình.

***Bảng 1.** Bốn nhóm nội dung trong Mẫu Đề cương chi tiết 20 mục năm 2026*

| Nhóm mục | Phạm vi | Nội dung chính bắt buộc |
| --- | --- | --- |
| Thông tin hành chính | Mục 1 – 8 | Mã học phần, ký hiệu, số tín chỉ, phân bố giờ lý thuyết/thực hành/tự học, giảng viên phụ trách chính và đồng giảng dạy, điều kiện tiên quyết/học trước/song hành, loại học phần, khối kiến thức |
| Nội dung & Chuẩn đầu ra | Mục 9 – 13 | Mô tả tóm tắt, mục tiêu học phần, bảng CLO năm cột theo bậc Bloom, ma trận ánh xạ CLO – PLO cho từng CTĐT sử dụng học phần, nhiệm vụ của sinh viên |
| Đánh giá & Kế hoạch | Mục 14 – 15 | Bảng phương pháp đánh giá bảy cột gắn trực tiếp với CLO có tổng trọng số 100%, kế hoạch giảng dạy và học theo tuần gồm năm cột |
| Học liệu & Phê duyệt | Mục 16 – 20 | Giáo trình chính, tài liệu tham khảo, quy định liêm chính học thuật, phần xác nhận phê duyệt của các cấp, nội dung khác nếu có |

### 1.2. Cơ sở kiến trúc phần mềm, xác thực và công nghệ sử dụng

Các quyết định về kiến trúc và công nghệ xuất phát trực tiếp từ bài toán thực tế của dự án: lược đồ CSDL gồm 53 bảng có nhiều quan hệ ràng buộc chéo, bước duyệt cuối cần giao dịch ACID an toàn, hệ thống phân quyền chặt cho năm vai trò cán bộ có kiêm nhiệm và toàn bộ hạ tầng chạy gọn trên một máy chủ đám mây duy nhất.

#### 1.2.1. Kiến trúc Modular Monolith và Feature-based SPA

Ở tầng Backend, nhóm chọn kiến trúc Modular Monolith thay vì tách nhỏ thành Microservices như so sánh ở Bảng 2. Mã nguồn NestJS [6] được chia rõ thành 28 feature module theo từng nhóm nghiệp vụ, nhưng vẫn build và chạy trên một tiến trình duy nhất, kết nối chung một CSDL PostgreSQL 18 [8] qua Prisma ORM [7]. Nhờ vậy, bước duyệt cuối cùng — gồm gộp working copy, tạo snapshot phiên bản mới và ghi log — có thể gom gọn trong một ACID transaction duy nhất mà không phải gánh thêm độ phức tạp của giao dịch phân tán.

Trên Web Frontend, mã nguồn được tổ chức theo từng tính năng (feature-based SPA) bằng React 19 [9], Vite 8, Ant Design 6, AntV G6 [10] và TanStack Query v5. Mỗi tính năng gom đủ phần gọi API, hook, component, trang và quy tắc kiểm tra form trong một thư mục, nên khi sửa một nghiệp vụ chỉ cần làm việc trong đúng thư mục đó.

***Bảng 2.** So sánh kiến trúc Modular Monolith và Microservices cho dự án*

| Tiêu chí | Modular Monolith (Được chọn) | Microservices |
| --- | --- | --- |
| Toàn vẹn giao dịch | Gom bước duyệt và ban hành phiên bản trong một ACID transaction trên cùng CSDL | Khó xử lý, phải dựng thêm Saga hoặc Outbox giữa nhiều dịch vụ |
| Tốc độ truy vấn | Join bảng và tính phạm vi trong ScopeService ngay trên CSDL, không qua bước gọi mạng nội bộ | Tăng độ trễ do phải gọi HTTP/gRPC qua lại mỗi lần kiểm tra quyền |
| Chi phí hạ tầng | Chạy gọn 5 service Docker Compose trên một VM OCI 12 GB RAM | Tốn nhiều RAM/CPU cho API Gateway, Service Discovery và nhiều DB riêng |
| Khả năng mở rộng | 28 feature module tách ranh giới rõ, dễ tách thành service riêng khi tải tăng | Tốn công dựng CI/CD, theo dõi log và vận hành ngay từ đầu |

#### 1.2.2. Xác thực Session Cookie và phân quyền RBAC ba tầng

Web React gọi REST API của Backend và dùng cơ chế xác thực session cookie lưu trên server bằng express-session kết hợp connect-pg-simple ghi vào bảng Session của PostgreSQL. Cookie trả về client chỉ chứa Session ID đã ký với các cờ HttpOnly, SameSite=Lax và Secure, tự động gia hạn khi có thao tác và hết hạn sau 60 phút không hoạt động. Mọi request thay đổi dữ liệu đều phải gửi kèm CSRF header x-requested-with như luồng xử lý ở Hình 2.

Nhóm không dùng JWT stateless như phân tích ở Bảng 3 vì nghiệp vụ quản lý đào tạo đòi hỏi khóa tài khoản hoặc thu hồi quyền phải có hiệu lực ngay lập tức. Ngoài ra, nhiều cán bộ kiêm nhiệm nhiều chức vụ cần đổi activeRoleCode trực tiếp trên thanh điều hướng mà không phải cấp lại cặp access và refresh token. Riêng nhóm endpoint /api/v1/\* dành cho máy chủ dDUT gọi server-to-server dùng middleware riêng và xác thực bằng X-Api-Key.

![Hình 2. Luồng xác thực Session Cookie và phân quyền RBAC ba tầng](PBL6-Bao-cao-moi-images/hinh-02.png)

***Hình 2.** Luồng xác thực Session Cookie và phân quyền RBAC ba tầng*

***Bảng 3.** So sánh xác thực Session Cookie và JWT Stateless*

| Tiêu chí | Session Cookie (Đang dùng) | JWT Stateless |
| --- | --- | --- |
| Thu hồi quyền ngay | Xóa bản ghi Session hoặc khóa User.status = DISABLED có hiệu lực ngay ở request sau | Access token vẫn dùng được tới lúc hết hạn trừ khi dựng thêm blacklist trên Redis |
| Đổi vai trò làm việc | Cập nhật thẳng session.activeRoleCode trong CSDL, giữ nguyên cookie hiện tại | Phải ký lại JWT mới và đồng bộ lại token phía client |
| Chống đánh cắp qua XSS | Cookie gắn cờ HttpOnly nên JavaScript không đọc được; quyền không lộ ở client | Lưu token ở localStorage dễ bị mã độc XSS đọc mất |
| Hỗ trợ trình duyệt | Trình duyệt tự gửi cookie, không cần viết mã lưu token | Phía client phải tự lưu token và gắn header Authorization Bearer |
| Chi phí xử lý | Tốn một truy vấn nhẹ tra bảng Session theo khóa chính sid ở mỗi request | Xác thực chữ ký ngay trên bộ nhớ, không cần tra CSDL |

#### 1.2.3. Tổng hợp Tech Stack sử dụng

Bảng 4 liệt kê toàn bộ Tech Stack, phiên bản thư viện và công cụ kiểm thử [11] được dùng trong dự án.

***Bảng 4.** Tổng hợp Tech Stack và thư viện chính của hệ thống*

| Thành phần | Công nghệ / Thư viện | Phiên bản | Vai trò trong hệ thống |
| --- | --- | --- | --- |
| Backend API | NestJS, TypeScript, Node.js | 12.1 / 6.0 / 24.x | Xây dựng 28 feature module, 246 REST API endpoint và tầng RBAC |
| ORM & Database | Prisma ORM, PostgreSQL ICU | 7.10 / 18 | Quản lý 53 bảng, 32 migration, dùng collation vi-VN sắp xếp tiếng Việt |
| Queue & Cache | BullMQ, Redis AOF | 6.3 / 8 | Chạy job nền gửi email nhắc hạn, xử lý tệp nhập, kích hoạt phiên bản đến kỳ và sao lưu định kỳ |
| Xuất tài liệu | ExcelJS, Chromium headless | 4.4 / Debian | Nhập/xuất file Excel mẫu và render PDF cho CTĐT, ĐCCT |
| Frontend Web | React, Vite, Ant Design vi\_VN | 19.3 / 8.3 / 6.6 | Giao diện web SPA gồm 25 module và 62 màn hình nghiệp vụ |
| Data & Graph UI | TanStack Query, AntV G6 | 5.104 / 5.0 | Quản lý cache gọi API và vẽ sơ đồ cây điều kiện học phần |
| Testing | Vitest, Playwright, k6 | 5.0 / 1.x / k6 | Chạy unit test, integration test, E2E trên trình duyệt và load test 200 VU |
| Infra & CI/CD | Terraform, Docker, Caddy, GitHub Actions | OCI / Caddy 2 | Dựng hạ tầng OCI, cấp HTTPS tự động, deploy kèm auto-rollback |

## CHƯƠNG 2. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG

### 2.1. Khảo sát hiện trạng và phân tích yêu cầu

Nhóm khảo sát yêu cầu trực tiếp với giảng viên và cán bộ phụ trách đào tạo của Khoa Công nghệ Thông tin, Trường Đại học Bách khoa Đà Nẵng, qua các buổi làm việc và hai đợt nghiệm thu UAT trên dữ liệu thực tế. Dữ liệu nền lấy từ hệ thống của Trường gồm 58 ngành đào tạo, 80 chương trình đào tạo, 2.292 học phần thuộc 31 đơn vị quản lý, 334 tài khoản cán bộ đang hoạt động và 6.149 phân công giảng dạy (nhập từ dữ liệu Trường kết hợp bổ sung chuẩn hóa các môn thiếu ánh xạ).

#### 2.1.1. Mô hình năm vai trò cán bộ và cơ chế Active Role

Thay vì chia đơn giản thành Admin và User, hệ thống bám sát cơ cấu quản lý đào tạo của Trường với năm vai trò cán bộ từ R1 đến R5 như Bảng 5. Hai vai trò R1 và R2 được gán trực tiếp qua bảng RoleAssignment theo quyết định bổ nhiệm; ba vai trò R3, R4 và R5 tự xác định từ dữ liệu phân công giám đốc CTĐT, thành viên nhóm chuyên môn và bảng phân công giảng dạy CourseLecturer, giúp quyền truy cập luôn khớp phân công thực tế mà không cần cập nhật tay. Mã R6 (Sinh viên) vẫn còn trong danh mục vai trò ở chế độ chỉ xem nhưng không có cổng riêng trên hệ thống.

Với cán bộ kiêm nhiệm nhiều vị trí, chẳng hạn vừa thuộc Ban lãnh đạo khoa vừa làm Giám đốc CTĐT kiêm Giảng viên giảng dạy, hệ thống tự chọn vai trò cao nhất khi đăng nhập và cho phép chuyển Active Role (vai trò đang làm việc, lưu trong activeRoleCode) ngay trên thanh điều hướng. Danh sách, trang chi tiết, hàng đợi duyệt và tệp Excel xuất ra đều lọc theo Active Role hiện tại, không cộng gộp quyền của vai trò khác.

***Bảng 5.** Phân quyền và phạm vi tài nguyên theo năm vai trò cán bộ trong hệ thống*

| Mã | Tên vai trò | Nguồn gán | Cấp duyệt | Phạm vi tài nguyên và trách nhiệm chính |
| --- | --- | --- | --- | --- |
| R1 | Phòng Đào tạo và Bảo đảm chất lượng | Gán trực tiếp | Cấp 4 (cuối) | Toàn trường; quản trị danh mục nền, khối kiến thức, học kỳ, khóa tuyển sinh, phê duyệt cuối và ban hành phiên bản |
| R2 | Ban lãnh đạo khoa | Gán theo Khoa | Cấp 3 | Toàn bộ ngành, CTĐT, học phần và nhóm chuyên môn thuộc Khoa; phê duyệt cấp Khoa trước khi trình Phòng Đào tạo và Bảo đảm chất lượng |
| R3 | Giám đốc CTĐT | Xác định từ phân công | Cấp 2 (song song) | Các CTĐT được giao phụ trách; lập đề xuất sửa khung CTĐT, PLO, ma trận; duyệt thay đổi học phần ảnh hưởng CTĐT |
| R4 | Điều phối nhóm chuyên môn | Xác định từ NCM | Cấp 1 | Học phần thuộc NCM; phân công trực tiếp giảng viên chính và đồng giảng dạy; duyệt đề xuất sửa học phần và ĐCCT |
| R5 | Giảng viên | Xác định từ CourseLecturer | Không duyệt | Chỉ các học phần được phân công dạy chính hoặc đồng giảng dạy và CTĐT chứa HP đó; soạn ĐCCT và gửi đề xuất |

#### 2.1.2. Đặc tả yêu cầu chức năng và phi chức năng

Đặc tả ban đầu có 109 yêu cầu chức năng và 27 yêu cầu phi chức năng. Ở đợt tinh gọn ngày 23/12/2026, 15 yêu cầu về hồ sơ sinh viên, xét tốt nghiệp và đồng bộ CSDL Trường được đưa ra ngoài phạm vi; 94 yêu cầu chức năng còn lại chia thành tám nhóm nghiệp vụ như Bảng 6. Ngoài CRUD danh mục, hệ thống có các chức năng kiểm tra tự động: phát hiện chu trình trong quan hệ tiên quyết, đối chiếu tổng tín chỉ của khung học kỳ, kiểm tra độ phủ ánh xạ CLO – PLO và kiểm tra từng CTĐT bị ảnh hưởng trước khi ban hành. Danh mục các nhóm REST API được tổng hợp tại Phụ lục B (Bảng 17).

***Bảng 6.** Tổng hợp tám nhóm yêu cầu chức năng chính của hệ thống*

| Nhóm chức năng | Mã tính năng | Mô tả nghiệp vụ cốt lõi |
| --- | --- | --- |
| Tổ chức & Phân quyền | F-01 – F-03 | Đăng nhập Session Cookie, ma trận quyền theo vai trò, chuyển Active Role, cây đơn vị và nhóm chuyên môn |
| Học phần & Giảng dạy | F-04 – F-05 | Quản lý 2.292 học phần, 7 khối kiến thức động, cờ học phần cốt lõi, phân công GV chính/phụ, quan hệ tiên quyết/học trước/song hành và nhóm tương đương |
| CTĐT & Khung chương trình | F-06 – F-08 | Quản lý ngành, CTĐT, phiên bản, định hướng chuyên ngành ProgramTrack, nhóm tự chọn, kiểm tra nhất quán tự động trước khi ban hành |
| ĐCCT 20 mục & PLO–CLO | F-10 – F-12 | ĐCCT chuẩn 20 mục năm 2026, bảng CLO, ma trận học phần – PLO dạng checkbox kèm số tín chỉ, ma trận CLO – PLO theo CTĐT, công thức điểm |
| Đề xuất & Phê duyệt 4 cấp | F-13, F-14, F-25 | Working copy riêng cho từng đề xuất, định tuyến duyệt 4 cấp, miễn duyệt Cấp 2 cho GDĐC, duyệt song song nhiều R3, bình luận, ủy quyền và nhắc hạn |
| Phiên bản & Báo cáo | F-09, F-15, F-16, F-23, F-24 | Ban hành phiên bản kèm văn bản phê duyệt, so sánh chênh lệch hai phiên bản, gán hàng loạt cho khóa tuyển sinh lọc theo năm nguồn, vô hiệu hóa và khôi phục dòng gán, đổi học kỳ hiệu lực, vẽ cây CTĐT, xuất PDF và Excel |
| Tích hợp dDUT | F-21 | Bốn tài nguyên REST chỉ đọc /api/v1 (học phần, chi tiết học phần, phiên bản CTĐT, đề cương), xác thực X-Api-Key, giới hạn tốc độ theo từng client và ghi nhật ký lượt gọi |
| Vận hành | F-26, F-27 | Sao lưu PostgreSQL và kho tệp kèm diễn tập phục hồi, theo dõi trạng thái sao lưu và healthcheck dịch vụ |

Về yêu cầu phi chức năng, mật khẩu được băm, toàn bộ lưu lượng chạy qua HTTPS TLS 1.3, phiên tự hết hạn sau 60 phút không hoạt động và quyền được kiểm tra ở máy chủ qua chuỗi Global Guard. Yêu cầu hiệu năng NFR-01 đặt ngưỡng độ trễ tra cứu dưới 2 giây với 200 người dùng đồng thời; riêng API /api/auth/me sau tối ưu đạt 78 ms. Giao diện Web dùng tiếng Việt thống nhất, không để lẫn nhãn tiếng Anh.

### 2.2. Thiết kế kiến trúc tổng thể, tổ chức Module và cấu trúc thư mục

Kiến trúc được trình bày theo thứ tự: ngữ cảnh hệ thống, các container khi vận hành, rồi đến cách chia module và phân tầng mã nguồn của Backend và Frontend.

#### 2.2.1. Sơ đồ ngữ cảnh và kiến trúc Container

Kiến trúc được vẽ theo mô hình C4 [4]. Ở mức C4 Context (Hình 3), hệ thống phục vụ năm vai trò cán bộ và làm việc với hai hệ thống bên ngoài: máy chủ SMTP gửi email nhắc hạn và hệ thống dDUT của Trường, bên chủ động gọi vào nhóm API chỉ đọc /api/v1.

![Hình 3. Sơ đồ ngữ cảnh hệ thống Quản lý Chương trình đào tạo (C4 Context)](PBL6-Bao-cao-moi-images/hinh-03.png)

***Hình 3.** Sơ đồ ngữ cảnh hệ thống Quản lý Chương trình đào tạo (C4 Context)*

Ở mức Container C4 (Hình 4), Docker Compose khai báo năm service: Caddy làm Reverse Proxy, xử lý HTTPS TLS với chứng chỉ Let's Encrypt, phục vụ trực tiếp các tệp tĩnh React SPA và chuyển tiếp yêu cầu /api/\* sang container NestJS API cổng nội bộ 3000; container API chạy song song bộ REST Controller, tiến trình xử lý BullMQ queue và Chromium headless để xuất PDF; service migrate chạy một lần thực thi prisma migrate deploy trước mỗi lần nâng cấp; PostgreSQL 18 lưu 53 bảng CSDL bao gồm cả bảng Session; Redis 8 bật AOF lưu hàng đợi công việc.

![Hình 4. Sơ đồ kiến trúc Container bên trong hệ thống (C4 Container)](PBL6-Bao-cao-moi-images/hinh-04.png)

***Hình 4.** Sơ đồ kiến trúc Container bên trong hệ thống (C4 Container)*

#### 2.2.2. Tổ chức Module và cấu trúc thư mục theo kiến trúc

Backend và Frontend dùng cách tổ chức mã nguồn phù hợp nền tảng của mình, nhưng cùng một nguyên tắc: chia theo miền nghiệp vụ, không gom theo loại tệp kỹ thuật. Hình 5 cho thấy các tầng và chiều phụ thuộc giữa chúng ở Backend và Frontend.

![Hình 5. Kiến trúc phân tầng và tổ chức Module của Backend và Frontend Web](PBL6-Bao-cao-moi-images/hinh-05.png)

***Hình 5.** Kiến trúc phân tầng và tổ chức Module của Backend và Frontend Web*

Cấu trúc thư mục thực tế của hai thành phần:

**Cấu trúc thư mục Backend NestJS — Modular Monolith (source/backend/src/)**

```text
source/backend/src/                   # Modular Monolith (Feature-based)
├── app.module.ts, app.setup.ts       # 28 module, 3 Global Guards, /api/v1
├── features/                         # 28 Feature Modules độc lập
│   ├── auth/, users/, permissions/   # Xác thực, tài khoản, ma trận quyền
│   ├── org-units/, subject-groups/   # Cây đơn vị, nhóm chuyên môn
│   ├── knowledge-blocks/, courses/   # 7 khối KT, học phần, phân công GV
│   ├── course-relations/, syllabi/   # Quan hệ HP, ĐCCT 20 mục, CLO
│   ├── majors/, programs/            # Ngành, CTĐT, phiên bản, định hướng
│   ├── curriculum/, outcomes/        # Khung CTĐT, PLO, ma trận, nhất quán
│   ├── change-requests/, releases/   # Đề xuất, duyệt 4 cấp, ban hành
│   ├── imports/, notifications/      # Nhập Excel, thông báo, email
│   ├── ddut-api/, backups/           # API dDUT (/api/v1/*), sao lưu
│   └── reports/, publication/        # Excel/PDF, cây CTĐT
└── shared/                           # auth, authz/ScopeService, prisma,
                                      # session, queue (BullMQ), filter
```

**Cấu trúc thư mục Frontend Web — Feature-based SPA (source/frontend/src/)**

```text
source/frontend/src/                  # Feature-based SPA (React 19 + Vite)
├── main.tsx, router.tsx, routes.ts   # Điểm vào, định tuyến 62 trang
├── features/<domain>/                # 25 Feature Modules
│   ├── api/                          # REST API gắn kiểu openapi-typescript
│   ├── hooks/                        # TanStack Query hooks
│   ├── components/                   # CourseGraphCanvas, PLO Grid...
│   ├── pages/                        # Màn hình định tuyến (*Page.tsx)
│   └── schema/                       # Quy tắc kiểm tra form phía client
└── shared/                           # design-system, AppLayout, auth
```

#### 2.2.3. Thiết kế kiến trúc triển khai và mở rộng tải trên Oracle Cloud

Để đáp ứng yêu cầu chịu tải 200 người dùng đồng thời đọc dữ liệu liên tục theo kịch bản k6, hạ tầng triển khai trên Oracle Cloud Infrastructure vùng ap-singapore-1 được thiết kế theo mô hình mở rộng ngang (scale-out) bằng Terraform (scale.tf, autoscale.tf, routing.tf, rebake.tf) trong VCN 10.0.0.0/16 như Hình 6. Tên miền ctdt.oguri-lab.io.vn phân giải qua AWS Route 53, còn lưu lượng HTTPS đi qua OCI Flexible Load Balancer (10–100 Mbps, thuật toán LEAST\_CONNECTIONS, kiểm tra /api/health mỗi 10 giây).

![Hình 6. Kiến trúc triển khai mở rộng tải trên Oracle Cloud với Load Balancer và Instance Pool](PBL6-Bao-cao-moi-images/hinh-06.png)

***Hình 6.** Kiến trúc triển khai mở rộng tải trên Oracle Cloud với Load Balancer và Instance Pool*

Các thành phần chính trong thiết kế hạ tầng được tổng hợp ở Bảng 7. Phần định tuyến (routing.tf) tách lưu lượng thành hai backend set: mọi đường dẫn tĩnh /\* đi riêng vào web-vm1 để index.html và các tệp JS/CSS có hash luôn thuộc cùng một bản build, tránh trắng trang 404 khi cập nhật từng phần; riêng /api/\* được chia đều cho VM1 và các máy trong Instance Pool qua Caddy cổng nội bộ :8080 (proxy vào NestJS :3000). Do phiên đăng nhập lưu tập trung ở PostgreSQL (connect-pg-simple) nên không cần sticky session, và chỉ VM1 bật xử lý BullMQ queue để tránh chạy trùng tác vụ nền.

***Bảng 7.** Các thành phần trong kiến trúc triển khai mở rộng tải trên Oracle Cloud*

| Thành phần | Vai trò và cấu hình chính |
| --- | --- |
| Load Balancer | OCI Flexible LB, nhận HTTPS TLS, thuật toán LEAST\_CONNECTIONS, healthcheck /api/health 10 s/lần |
| VM1 (10.0.1.3) | Caddy (:443, :8080) proxy sang NestJS API 1 (:3000, bật BullMQ queue worker), PostgreSQL 18 (:5432), Redis 8 AOF (:6379) |
| NFS (VM1) | Chia sẻ thư mục tệp đính kèm /srv/ctdt/files qua cổng 2049, chỉ mở trong subnet nội bộ 10.0.1.0/24 |
| Instance Pool | Mặc định 1 máy API VM 2 chạy Caddy (:8080) proxy sang NestJS (:3000) với QUEUE\_WORKERS\_ENABLED=false, nối DB/Redis trên VM1 qua IP nội bộ |
| Autoscaling | Cooldown 300 s; CPU trung bình pool &gt; 70% thì thêm 1 VM (tối đa 3 VM pool, tổng 4 máy API), &lt; 30% thì bớt về tối thiểu 1 VM pool |

### 2.3. Thiết kế luồng nghiệp vụ và trạng thái

#### 2.3.1. Sơ đồ Use Case theo năm vai trò cán bộ

Hệ thống có 71 Use Case theo chuẩn UML 2.5.1 [5] sau khi bỏ 13 Use Case ngoài phạm vi, gắn với quyền của từng vai trò R1 đến R5 (Hình 7). Mọi thao tác ghi lên phiên bản đã ban hành đều phải đi qua luồng đề xuất thay đổi, trừ hai ngoại lệ đã thống nhất với Khoa là Điều phối nhóm chuyên môn R4 phân công trực tiếp giảng viên dạy học phần và Phòng Đào tạo và Bảo đảm chất lượng R1 cấu hình khối kiến thức hoặc gán khóa tuyển sinh.

![Hình 7. Sơ đồ Use Case tổng quan theo năm vai trò R1–R5](PBL6-Bao-cao-moi-images/hinh-07.png)

***Hình 7.** Sơ đồ Use Case tổng quan theo năm vai trò R1–R5*

#### 2.3.2. Sơ đồ tuần tự quy trình đề xuất và phê duyệt bốn cấp

Khi giảng viên R5 hoặc Giám đốc CTĐT R3 tạo đề xuất chỉnh sửa dữ liệu đã ban hành, hệ thống tự tạo một working copy sao chép từ bản đang hiệu lực để chỉnh sửa độc lập. Khi bấm nộp duyệt, bộ định tuyến RoutingPlanner căn cứ loại đề xuất và khối kiến thức của học phần để khởi tạo các bước duyệt. Với nhánh học phần và ĐCCT, đề xuất đi qua Cấp 1 Điều phối nhóm chuyên môn R4, sau đó rẽ hai nhánh: nếu học phần thuộc khối yêu cầu duyệt Cấp 2 thì gửi duyệt song song đến toàn bộ Giám đốc CTĐT R3 có sử dụng học phần đó; nếu học phần thuộc khối Giáo dục đại cương hoặc được đánh dấu miễn Cấp 2 thì chuyển thẳng lên Cấp 3 Ban lãnh đạo khoa R2. Sau khi R2 thông qua, đề xuất lên Cấp 4 Phòng Đào tạo và Bảo đảm chất lượng R1 để kiểm tra cuối, tải tệp văn bản Hiệu trưởng ký duyệt và thực thi transaction hợp nhất ban hành phiên bản mới (Hình 8).

![Hình 8. Sơ đồ tuần tự quy trình đề xuất và phê duyệt đa cấp](PBL6-Bao-cao-moi-images/hinh-08.png)

***Hình 8.** Sơ đồ tuần tự quy trình đề xuất và phê duyệt đa cấp*

#### 2.3.3. Luồng trạng thái phiên bản CTĐT và đề xuất thay đổi

Hai thực thể ProgramVersion và ChangeRequest có luồng trạng thái tách bạch như Hình 9. Phiên bản CTĐT bắt đầu ở DRAFT; khi được ban hành thì sang PENDING để chờ học kỳ hiệu lực, đến học kỳ đó chuyển thành ACTIVE và sang HISTORICAL khi có phiên bản mới thay thế. Nếu học kỳ hiệu lực đã bắt đầu, phiên bản vào thẳng ACTIVE. Muốn cập nhật bản ACTIVE phải nhân bản thành bản nháp mới. Đề cương chi tiết đi theo vòng đời tương tự với các trạng thái DRAFT, PENDING, PUBLISHED và HISTORICAL. Đề xuất thay đổi đi từ DRAFT qua các trạng thái PENDING\_L1 đến PENDING\_L4 tùy nhánh duyệt (nhánh CTĐT đi thẳng Cấp 3 sang Cấp 4; khối GDĐC miễn Cấp 2) để đạt APPROVED rồi EFFECTIVE khi áp dụng; khi có quyết định hoàn trả (RETURN) thì quay lại DRAFT để sửa, hoặc kết thúc ở WITHDRAWN/REJECTED khi rút hay từ chối.

![Hình 9. Sơ đồ trạng thái của phiên bản CTĐT và đề xuất thay đổi](PBL6-Bao-cao-moi-images/hinh-09.png)

***Hình 9.** Sơ đồ trạng thái của phiên bản CTĐT và đề xuất thay đổi*

### 2.4. Thiết kế cơ sở dữ liệu

Cơ sở dữ liệu triển khai trên PostgreSQL 18 sử dụng Prisma ORM 7 với 53 bảng thực thể, 34 kiểu enum và 32 migration. Để khóa chính, khóa ngoại và quan hệ 1:N dễ đọc, ERD được tách thành hai sơ đồ theo hai nhóm nghiệp vụ, kèm bảng đặc tả cột của các bảng trọng yếu.

#### 2.4.1. Sơ đồ thực thể – quan hệ ERD

Hình 10 biểu diễn Cụm 1 gồm các thực thể Tổ chức, Học phần, Phân công giảng viên, Đề cương chi tiết 20 mục và Chương trình đào tạo – Chuẩn đầu ra cùng các khóa ngoại và quan hệ 1:N chủ đạo.

![Hình 10. Sơ đồ ERD Cụm 1: Tổ chức, Học phần, Phân công giảng viên, ĐCCT 20 mục và CTĐT – PLO/CLO](PBL6-Bao-cao-moi-images/hinh-10.png)

***Hình 10.** Sơ đồ ERD Cụm 1: Tổ chức, Học phần, Phân công giảng viên, ĐCCT 20 mục và CTĐT – PLO/CLO*

Tiếp theo, Hình 11 biểu diễn Cụm 2 gồm nhóm bảng phục vụ quy trình Đề xuất – Phê duyệt đa cấp, Ủy quyền, Gán phiên bản cho khóa tuyển sinh kèm nhật ký vô hiệu hóa/khôi phục và Tích hợp API dDUT.

![Hình 11. Sơ đồ ERD Cụm 2: Đề xuất – Phê duyệt đa cấp, Gán khóa và Tích hợp dDUT](PBL6-Bao-cao-moi-images/hinh-11.png)

***Hình 11.** Sơ đồ ERD Cụm 2: Đề xuất – Phê duyệt đa cấp, Gán khóa và Tích hợp dDUT*

#### 2.4.2. Phân nhóm 53 bảng và đặc tả thiết kế các bảng trọng yếu

Bảng 8 tổng hợp cách phân bổ 53 bảng CSDL theo năm cụm nghiệp vụ, còn Bảng 9 đặc tả các cột chính và ràng buộc khóa của mười bảng trọng yếu khớp trực tiếp với lược đồ Prisma.

***Bảng 8.** Phân bố 53 bảng cơ sở dữ liệu theo năm cụm nghiệp vụ*

| Cụm nghiệp vụ | Số bảng | Các bảng đại diện | Ràng buộc và kỹ thuật nổi bật |
| --- | --- | --- | --- |
| Tổ chức & Phân quyền | 10 | OrgUnit, User, Role, Permission, RoleAssignment, SubjectGroup, Session | Cây đơn vị cha – con; partial unique index khi revokedAt IS NULL cho phép bổ nhiệm lại trong ngày; lưu session bền vững |
| Học phần & ĐCCT 20 mục | 12 | KnowledgeBlock, Course, CourseLecturer, CourseRelation, EquivalentCourseGroup, Syllabus, CLO, WeeklyContent, AssessmentComponent | Khối kiến thức động có cờ requiresDirectorApproval; quan hệ N–N giảng viên học phần có isPrimary; lưu đủ 20 mục ĐCCT 2026 |
| CTĐT & Chuẩn đầu ra | 10 | Major, Program, ProgramVersion, ProgramTrack, ElectiveGroup, CurriculumItem, PLO, CoursePLOMapping, CLOPLOMapping | Phiên bản không sửa trực tiếp sau ban hành; tách định hướng ProgramTrack có sortOrder tự tăng; mức I/T/U trên CoursePLOMapping |
| Đề xuất & Thông báo | 12 | ChangeRequest, ChangeRequestCohort, ChangeItem, ApprovalLevelConfig, ApprovalStep, ApprovalDelegation, Comment, Notification | Working copy riêng liên kết qua sourceRequestId; duyệt song song Cấp 2; bình luận, ủy quyền và email nhắc hạn |
| Khóa áp dụng & Tích hợp | 9 | Semester, Cohort, CohortVersion, CohortVersionEvent, ImportBatch, IntegrationClient, IntegrationRateWindow, IntegrationCallLog | Gán phiên bản theo khóa, vô hiệu hóa mềm có nhật ký từng lần thao tác; lô nhập Excel; giới hạn tốc độ gọi API dDUT |

***Bảng 9.** Thiết kế chi tiết cột dữ liệu của các bảng trọng yếu trong hệ thống*

| Bảng | Cột chính | Kiểu dữ liệu | Khóa / Ràng buộc | Ý nghĩa nghiệp vụ |
| --- | --- | --- | --- | --- |
| KnowledgeBlock | id, blockCode, blockName, requiresDirectorApproval, sortOrder | String, Boolean, Int | PK id; UK blockCode | Quản lý 7 khối kiến thức chuẩn và cờ bật/tắt bắt buộc duyệt Cấp 2 |
| Course | id, courseCode, courseName, credits, knowledgeBlockId, ownerGroupId, isCore, requiresDirectorApprovalOverride | String, Decimal, Boolean | PK id; UK courseCode; FK knowledgeBlockId, ownerGroupId | Học phần gốc; hỗ trợ đánh dấu học phần cốt lõi và ngoại lệ duyệt Cấp 2 riêng từng môn |
| CourseLecturer | id, courseId, lecturerId, isPrimary, assignedById | String, Boolean | PK id; UK(courseId, lecturerId); FK courseId, lecturerId | Phân công giảng viên phụ trách chính và đồng giảng dạy cho từng học phần |
| Syllabus | id, courseId, revisionNumber, status, sourceRequestId, timeAllocation, courseDescription, objectives, studentDuties, academicEthics | String, Int?, Enum, Text/JSON | PK id; UK(courseId, revisionNumber); FK courseId | Lưu phiên bản ĐCCT chuẩn 20 mục 2026; hỗ trợ working copy gắn với đề xuất thay đổi |
| ProgramVersion | id, programId, versionNumber, status, totalCredits, minGraduationGpa, decisionNumber, signedDate, effectiveSemesterId, publishedAt | String?, Enum, Decimal, DateTime | PK id; UK(programId, versionNumber); FK programId | Phiên bản CTĐT không sửa sau khi ban hành; số văn bản phê duyệt cho phép để trống |
| CurriculumItem | id, versionId, courseId, trackId, electiveGroupId, plannedSemester, isElective, isCore | String, Int, Boolean | PK id; FK versionId, courseId, trackId, electiveGroupId | Một dòng học phần trong khung CTĐT gắn học kỳ dự kiến và định hướng chuyên ngành |
| ChangeRequest | id, requestCode, requestType, status, createdById, basisDocumentNumber | String, Enum | PK id; UK requestCode; FK createdById | Hồ sơ đề xuất thay đổi; working copy liên kết ngược qua sourceRequestId |
| ApprovalStep | id, changeRequestId, approvalLevel, approverId, action, recordedAt, remark | String, Int, Enum, DateTime, Text | PK id; FK changeRequestId, approverId | Từng bước duyệt Cấp 1 đến Cấp 4; hỗ trợ nhiều bản ghi song song ở Cấp 2 |
| RoleAssignment | id, userId, roleId, scopeUnitId, validFrom, revokedAt, createdAt | String, DateTime | PK id; Partial UK(userId, roleId, scopeUnitId, validFrom) WHERE revokedAt IS NULL | Gán vai trò R1/R2 theo đơn vị; cho phép thu hồi và bổ nhiệm lại trong cùng ngày |
| CohortVersionEvent | assignmentId, revision, action, actorId, recordedAt, programVersionId, fromSemesterId | String, Int, Enum, DateTime | PK(assignmentId, revision); FK assignmentId, actorId, programVersionId, fromSemesterId | Nhật ký từng lần vô hiệu hóa hoặc khôi phục dòng gán phiên bản cho khóa tuyển sinh |

### 2.5. Thiết kế giao diện Web

Giao diện Web dùng màu xanh #0071A6 của Trường trên nền sáng, ưu tiên bảng biểu dễ đọc và độ tương phản chữ đạt WCAG AA.

Ứng dụng Web gồm 62 trang chia theo thanh điều hướng dọc bên trái tự động ẩn hiện theo quyền của Active Role hiện tại. Ở cuối thanh điều hướng bố trí bộ chuyển đổi Active Role dạng thẻ gọn giúp cán bộ kiêm nhiệm chuyển nhanh từ R1 đến R5. Các màn hình chính được rút gọn để ít phải bấm: trang Chi tiết học phần hiển thị liền mạch thông tin chung, bảng phân công giảng viên và toàn bộ ĐCCT 20 mục kèm tab Lịch sử điều chỉnh; Mục 12 ĐCCT dùng ô chọn CTĐT để vẽ ma trận CLO – PLO chuẩn bảng thay vì hiển thị hàng chục thẻ tràn màn hình; ma trận HP – PLO chuyển sang ô đánh dấu checkbox kèm cột Số tín chỉ; Cây CTĐT AntV G6 phân biệt rõ ba loại mũi tên gồm Tiên quyết nét liền đỏ, Học trước nét liền xanh dương và Song hành nét đứt cam, tự động cuộn ngang đến học phần được chọn.

## CHƯƠNG 3. TRIỂN KHAI VÀ ĐÁNH GIÁ KẾT QUẢ

### 3.1. Phân công công việc và quy trình phát triển

Mã nguồn nằm trên kho GitHub curriculum-management của tổ chức PBL6-cur-management, chứa Backend NestJS, Frontend React, kiểm thử Playwright, kịch bản tải k6, cấu hình Terraform và Docker. Nhóm làm việc qua Pull Request, CI phải xanh mới được merge vào main.

#### 3.1.1. Phân công nhiệm vụ các thành viên

Bảng 10 nêu phân công nhiệm vụ của từng thành viên trong nhóm.

***Bảng 10.** Phân công nhiệm vụ thực hiện đồ án của nhóm sinh viên*

| MSSV | Họ và tên | Lớp | Vai trò và hạng mục phụ trách chính |
| --- | --- | --- | --- |
| 102230239 | Nguyễn Thanh Hiếu | 23T\_DT2 |  |
| 102230248 | Nguyễn Mạnh Kiên | 23T\_DT2 | Phân tích nghiệp vụ; hỗ trợ phát triển module quản lý học phần (F-04), quan hệ học phần (F-05) và nhập xuất Excel (F-09); viết bộ ca kiểm thử chức năng |
| 102230271 | Nguyễn Văn Tiến | 23T\_DT2 |  |
| 102230407 | Homnabounlath Hutsany | 23T\_DT4 |  |

#### 3.1.2. Quy mô mã nguồn đã triển khai

Bảng 11 thống kê quy mô mã nguồn và dữ liệu đang vận hành trên máy chủ.

***Bảng 11.** Thống kê quy mô mã nguồn và dữ liệu thực tế của hệ thống*

| Thành phần | Quy mô kỹ thuật đo trực tiếp từ kho mã nguồn |
| --- | --- |
| Backend NestJS | 28 feature module, 40 controller, 246 REST API endpoint, 53 bảng Prisma, 34 enum, 32 migration |
| Frontend React | 25 feature module, 62 file trang nghiệp vụ, kiểu dữ liệu API sinh tự động từ OpenAPI |
| Dữ liệu ĐHBK | 58 ngành, 80 CTĐT, 2.292 học phần, 7 khối kiến thức, 31 đơn vị, 334 cán bộ, 6.149 phân công GV (gồm nhập từ nguồn Trường và bổ sung chuẩn hóa) |

### 3.2. Triển khai hệ thống Web quản lý chương trình đào tạo

Hệ thống Web đang vận hành tại https://ctdt.oguri-lab.io.vn trên dữ liệu của Trường. Các mục dưới đây trình bày những luồng chính kèm ảnh chụp từ môi trường triển khai.

#### 3.2.1. Chuyển đổi Active Role và phân tách phạm vi dữ liệu

Đăng nhập xong, hệ thống tự chọn vai trò cao nhất của tài khoản. Cán bộ kiêm nhiệm đổi vai trò bằng nút ở cuối Sidebar (Hình 12); khi gọi POST /api/auth/active-role, máy chủ cập nhật phiên và lọc lại danh mục ngành, CTĐT, học phần, hàng đợi duyệt và tệp Excel xuất ra theo phạm vi của vai trò mới.

![Hình 12. Bộ chuyển đổi vai trò làm việc trực tiếp trên thanh Sidebar cho cán bộ kiêm nhiệm](PBL6-Bao-cao-moi-images/hinh-12.png)

***Hình 12.** Bộ chuyển đổi vai trò làm việc trực tiếp trên thanh Sidebar cho cán bộ kiêm nhiệm*

Hình 13 và Hình 14 cho thấy phạm vi dữ liệu trên hai tài khoản thực tế: Giảng viên Nguyễn Thành Thân vai trò R5 chỉ xem được đúng 10 học phần được phân công giảng dạy, còn Ban lãnh đạo Khoa Điện tử và Trí tuệ nhân tạo vai trò R2 chỉ xem 30 CTĐT của Khoa mình và nhận 403 nếu mở dữ liệu Khoa khác.

![Hình 13. Danh sách học phần lọc chặt theo phân công giảng dạy đối với tài khoản Giảng viên R5](PBL6-Bao-cao-moi-images/hinh-13.png)

***Hình 13.** Danh sách học phần lọc chặt theo phân công giảng dạy đối với tài khoản Giảng viên R5*

![Hình 14. Danh sách CTĐT lọc riêng theo Khoa đối với Ban lãnh đạo Khoa Điện tử và TTNT](PBL6-Bao-cao-moi-images/hinh-14.png)

***Hình 14.** Danh sách CTĐT lọc riêng theo Khoa đối với Ban lãnh đạo Khoa Điện tử và TTNT*

#### 3.2.2. Quản lý Khối kiến thức động, Học phần và ĐCCT 20 mục

Phòng Đào tạo và Bảo đảm chất lượng quản lý bảy khối kiến thức chuẩn và bật/tắt yêu cầu duyệt Cấp 2 trên từng khối (Hình 15). Khối Giáo dục đại cương mặc định miễn duyệt Cấp 2, vì nếu không một thay đổi sẽ phải chờ duyệt chéo hàng chục chương trình; từng học phần vẫn đặt được ngoại lệ riêng.

![Hình 15. Trang quản lý bảy khối kiến thức chuẩn và cấu hình quy tắc miễn duyệt Cấp 2](PBL6-Bao-cao-moi-images/hinh-15.png)

***Hình 15.** Trang quản lý bảy khối kiến thức chuẩn và cấu hình quy tắc miễn duyệt Cấp 2*

Danh mục học phần lọc được theo khoa, nhóm chuyên môn, khối kiến thức, đánh dấu học phần cốt lõi và xuất Excel theo phạm vi vai trò (Hình 16). Trang Chi tiết học phần có sẵn bảng giảng viên chính/phụ, ĐCCT 20 mục và tab Lịch sử điều chỉnh (Hình 17, 18, 19). Các trường tiếng Anh không dùng đã được ẩn khỏi giao diện.

![Hình 16. Danh mục học phần Khoa CNTT hiển thị Khối kiến thức, nhãn Cốt lõi và nút Xuất Excel](PBL6-Bao-cao-moi-images/hinh-16.png)

***Hình 16.** Danh mục học phần Khoa CNTT hiển thị Khối kiến thức, nhãn Cốt lõi và nút Xuất Excel*

![Hình 17. Chi tiết học phần với bảng giảng viên chính/phụ và ĐCCT nhúng trực tiếp](PBL6-Bao-cao-moi-images/hinh-17.png)

***Hình 17.** Chi tiết học phần với bảng giảng viên chính/phụ và ĐCCT nhúng trực tiếp*

![Hình 18. Đề cương chi tiết học phần chuẩn hóa 20 mục năm 2026](PBL6-Bao-cao-moi-images/hinh-18.png)

***Hình 18.** Đề cương chi tiết học phần chuẩn hóa 20 mục năm 2026*

![Hình 19. Mục 12 ĐCCT hiển thị ma trận CLO – PLO theo chương trình đào tạo được chọn](PBL6-Bao-cao-moi-images/hinh-19.png)

***Hình 19.** Mục 12 ĐCCT hiển thị ma trận CLO – PLO theo chương trình đào tạo được chọn*

#### 3.2.3. Ma trận Học phần – PLO và Cây chương trình đào tạo

Ma trận Học phần – PLO dùng ô checkbox kèm cột Số tín chỉ, nhìn là biết học phần nào phủ PLO nào (Hình 20). Cây CTĐT vẽ bằng AntV G6 (Hình 21), học phần xếp theo cột học kỳ với ba kiểu mũi tên: nét liền đỏ cho Tiên quyết, nét liền xanh dương cho Học trước và nét đứt cam cho Song hành; chọn một học phần trong danh sách thì đồ thị tự cuộn ngang tới đúng học kỳ của nó.

![Hình 20. Ma trận Học phần – PLO dạng ô đánh dấu checkbox kèm cột Số tín chỉ](PBL6-Bao-cao-moi-images/hinh-20.png)

***Hình 20.** Ma trận Học phần – PLO dạng ô đánh dấu checkbox kèm cột Số tín chỉ*

![Hình 21. Cây CTĐT tự cuộn sang HK8–HK10 làm nổi bật hai mũi tên đỏ Tiên quyết trên CNTT-KS-CNPM](PBL6-Bao-cao-moi-images/hinh-21.png)

***Hình 21.** Cây CTĐT tự cuộn sang HK8–HK10 làm nổi bật hai mũi tên đỏ Tiên quyết trên CNTT-KS-CNPM*

#### 3.2.4. Phê duyệt cuối R1 và gán phiên bản hàng loạt theo khóa

Ở bước phê duyệt cuối của Phòng Đào tạo và Bảo đảm chất lượng (Hình 22, 23), cán bộ nhập số văn bản phê duyệt (tùy chọn), chọn ngày phê duyệt và tải tệp văn bản Hiệu trưởng đã ký lên trước khi ban hành. Hộp thoại gán CTĐT hàng loạt (Hình 24) lọc theo một năm nguồn để copy nhanh danh sách CTĐT của khóa trước sang khóa tuyển sinh mới.

![Hình 22. Màn hình Quy trình phê duyệt mô tả luồng bốn cấp và nhánh miễn duyệt Cấp 2](PBL6-Bao-cao-moi-images/hinh-22.png)

***Hình 22.** Màn hình Quy trình phê duyệt mô tả luồng bốn cấp và nhánh miễn duyệt Cấp 2*

![Hình 23. Màn hình Phê duyệt cuối R1 hỗ trợ tải lên trực tiếp văn bản Hiệu trưởng ký duyệt](PBL6-Bao-cao-moi-images/hinh-23.png)

***Hình 23.** Màn hình Phê duyệt cuối R1 hỗ trợ tải lên trực tiếp văn bản Hiệu trưởng ký duyệt*

![Hình 24. Hộp thoại áp dụng nhanh CTĐT hiện hành cho khóa tuyển sinh mới theo bộ lọc một năm](PBL6-Bao-cao-moi-images/hinh-24.png)

***Hình 24.** Hộp thoại áp dụng nhanh CTĐT hiện hành cho khóa tuyển sinh mới theo bộ lọc một năm*

#### 3.2.5. Các cập nhật mới nhất ở bản v2.0.0 và v2.1.0

Hai bản phát hành ngày 23 và 24/12/2026 tập trung vào hai việc. Thứ nhất, hệ thống được thu về đúng phạm vi quản lý chương trình đào tạo: các phân hệ hồ sơ sinh viên, xét tốt nghiệp và đồng bộ CSDL Trường được gỡ bỏ, CSDL giảm từ 68 xuống 53 bảng, Backend từ 33 xuống 28 module, còn nhóm API /api/v1 cho dDUT được giữ lại. Thứ hai, các bước ban hành, đổi học kỳ hiệu lực và gán khóa được siết chặt như Bảng 12.

***Bảng 12.** Các thay đổi nghiệp vụ chính trong bản v2.0.0 và v2.1.0*

| Nội dung | Cách hoạt động | Quy tắc kiểm soát |
| --- | --- | --- |
| Ban hành cho nhiều CTĐT cùng lúc | Duyệt cuối một thay đổi ĐCCT, công thức điểm hoặc CLO sẽ ban hành bản ĐCCT mới và tạo phiên bản phụ mới cho mọi CTĐT đang dùng học phần | Chạy trong một transaction, một CTĐT lỗi thì hủy toàn bộ; trả mã 409 nếu danh sách CTĐT ảnh hưởng đã đổi so với lúc duyệt hoặc xem trước |
| Vô hiệu hóa và khôi phục dòng gán khóa | Đánh dấu disabledAt thay vì xóa; khi khôi phục có thể chuyển sang bản đính chính mới nhất | Mỗi lần thao tác ghi một CohortVersionEvent; số revision chặn hai người ghi đè nhau |
| Đổi học kỳ hiệu lực | R1 đổi học kỳ của phiên bản đang chờ hiệu lực, mặc định chuyển luôn lịch gán khóa đi kèm | Chỉ áp dụng cho trạng thái PENDING và bắt buộc ghi lý do; chọn học kỳ đã bắt đầu thì có hiệu lực ngay |
| Trạng thái chờ hiệu lực của ĐCCT | ĐCCT đã duyệt cho kỳ sau nằm ở tab riêng, không thay bản đang dạy | Đi theo thứ tự DRAFT, PENDING, PUBLISHED, HISTORICAL |
| Thay đổi cách tính điểm | Áp dụng khi đề xuất có sửa công thức điểm, thành phần đánh giá hoặc ánh xạ đánh giá – CLO | Không được có hiệu lực ở học kỳ đã bắt đầu (BR-16) |
| Gán phiên bản cho nhiều khóa | Hộp thoại cảnh báo lịch trùng học kỳ và trường hợp đưa khóa về phiên bản lịch sử | Không gán trước năm tuyển sinh của khóa; trùng học kỳ phải tích chọn thay thế |
| Sơ đồ quan hệ học phần | Vẽ học phần liên quan ngay trên trang Chi tiết học phần, lọc được theo mã, tên hoặc loại quan hệ | Dùng chung dữ liệu tiên quyết, học trước, song hành |

Màn hình Phê duyệt cuối (Hình 25) liệt kê từng CTĐT bị ảnh hưởng, số phiên bản mới và kết quả kiểm tra. Trong ví dụ này, học phần được 35 CTĐT dùng chung, 24 CTĐT đạt kiểm tra nhất quán, và hệ thống chưa cho ban hành vì 11 CTĐT còn thiếu bước duyệt.

![Hình 25. Phê duyệt cuối kèm danh sách CTĐT bị ảnh hưởng và kết quả kiểm tra trước ban hành](PBL6-Bao-cao-moi-images/hinh-25.png)

***Hình 25.** Phê duyệt cuối kèm danh sách CTĐT bị ảnh hưởng và kết quả kiểm tra trước ban hành*

Khi cần dời học kỳ, hộp thoại ở Hình 26 cho xem trạng thái và lịch gán khóa trước – sau khi đổi, kèm cảnh báo rủi ro. ĐCCT đã duyệt cho kỳ sau được tách sang tab Chờ hiệu lực (Hình 27).

![Hình 26. Hộp thoại Đổi học kỳ hiệu lực với bảng so sánh trước – sau và cảnh báo rủi ro](PBL6-Bao-cao-moi-images/hinh-26.png)

***Hình 26.** Hộp thoại Đổi học kỳ hiệu lực với bảng so sánh trước – sau và cảnh báo rủi ro*

![Hình 27. ĐCCT đã duyệt chờ hiệu lực được tách riêng khỏi bản đang ban hành](PBL6-Bao-cao-moi-images/hinh-27.png)

***Hình 27.** ĐCCT đã duyệt chờ hiệu lực được tách riêng khỏi bản đang ban hành*

Với khóa tuyển sinh, mỗi dòng gán có nút Vô hiệu hóa hoặc Khôi phục (Hình 28), còn hộp thoại gán phiên bản tự phát hiện lịch trùng và cảnh báo khi chọn phiên bản lịch sử (Hình 29).

![Hình 28. Lịch gán phiên bản theo khóa với thao tác Vô hiệu hóa và Khôi phục](PBL6-Bao-cao-moi-images/hinh-28.png)

***Hình 28.** Lịch gán phiên bản theo khóa với thao tác Vô hiệu hóa và Khôi phục*

![Hình 29. Hộp thoại Gán phiên bản phát hiện lịch trùng và cảnh báo phiên bản lịch sử](PBL6-Bao-cao-moi-images/hinh-29.png)

***Hình 29.** Hộp thoại Gán phiên bản phát hiện lịch trùng và cảnh báo phiên bản lịch sử*

Trang Chi tiết học phần có thêm sơ đồ quan hệ (Hình 30): học phần cần học trước nằm bên trái, học phần học sau nằm bên phải học phần đang xem.

![Hình 30. Sơ đồ quan hệ học phần trên trang Chi tiết học phần Lập trình mạng](PBL6-Bao-cao-moi-images/hinh-30.png)

***Hình 30.** Sơ đồ quan hệ học phần trên trang Chi tiết học phần Lập trình mạng*

### 3.3. Triển khai vận hành và pipeline CI/CD

Hệ thống vận hành thực tế tại https://ctdt.oguri-lab.io.vn theo thiết kế hạ tầng Oracle Cloud (mục 2.2.3), quản lý bằng Terraform cùng cloud-init, tên miền trỏ qua AWS Route 53 và chứng chỉ TLS Let's Encrypt do Caddy tự cấp và gia hạn.

#### 3.3.1. Pipeline CI/CD, đồng bộ Pool và Auto-Rollback

Khi có Pull Request hoặc push lên main, GitHub Actions dùng dorny/paths-filter để biết thành phần nào thay đổi rồi chạy song song build, type-check, oxlint và smoke test (job terraform validate chạy độc lập khi có sửa hạ tầng). Khi job backend và frontend đạt, job deploy đóng gói mã bằng git archive, gửi qua SSH sang VM1 và chạy deploy-release.sh: build image mới, chạy service migrate cho Prisma migration, thay container api và caddy rồi kiểm tra /api/health qua HTTPS (Hình 31). Healthcheck lỗi thì script tự rollback về bản ổn định gần nhất.

![Hình 31. Pipeline CI/CD tự động qua GitHub Actions, đồng bộ Pool và Auto-Rollback](PBL6-Bao-cao-moi-images/hinh-31.png)

***Hình 31.** Pipeline CI/CD tự động qua GitHub Actions, đồng bộ Pool và Auto-Rollback*

Khi vận hành với Instance Pool, pipeline gọi thêm ci-pool.sh build trước khi chuyển VM1 rồi ci-pool.sh switch để đồng bộ bản phát hành cho các máy pool, kết hợp các script ở Bảng 13 để đồng bộ lúc boot và chụp lại custom image cho máy autoscale mới.

***Bảng 13.** Các script triển khai và đồng bộ phiên bản giữa VM1 và Instance Pool*

| Script | Nhiệm vụ |
| --- | --- |
| deploy-release.sh | Build image, chạy migrate, thay container api và caddy trên VM1, kiểm tra /api/health, tự rollback nếu lỗi |
| ci-pool.sh, update-pool.sh | CI gọi ci-pool.sh build/switch đồng bộ pool; update-pool.sh hỗ trợ drain/undrain vận hành từng máy |
| pool-sync.sh | Chạy lúc máy pool khởi động để tải đúng bản phát hành của VM1 và mở cổng qua iptables sau khi sẵn sàng |
| rebake-image.sh | Chụp lại custom image và cập nhật Instance Configuration để máy autoscale mới khởi động đúng bản mới nhất |

#### 3.3.2. Bảo mật container và sao lưu phục hồi

Về bảo mật, container Backend chạy với root filesystem chỉ đọc, bỏ hết Linux capabilities, chặn nâng quyền và nạp biến bí mật từ /srv/ctdt/demo.env (quyền 600, chỉ nằm trên máy chủ). Caddy trả 404 cho /api/docs (Swagger) trên môi trường công khai. Phân hệ F-26 chạy lịch sao lưu độc lập lúc 02 giờ sáng gồm pg\_dump PostgreSQL và kho tệp đính kèm, giữ 30 bộ gần nhất, kèm CLI để diễn tập phục hồi.

### 3.4. Kiểm thử hệ thống và kết quả nghiệm thu UAT

#### 3.4.1. Kết quả kiểm thử tự động, hiệu năng và kiểm thử tải

Nhóm kiểm thử ở các lớp unit, integration/e2e-spec, E2E trình duyệt bằng Playwright và load test bằng k6 (Bảng 14). Khi đo trực tiếp trên máy chủ, nhóm phát hiện các truy vấn tuần tự trong ScopeService làm /api/auth/me mất 2.011 ms; chuyển sang Promise.all thì còn 78 ms, nhanh hơn khoảng 25 lần. Ở bài đo k6 trước đợt tinh gọn, chạy 200 người dùng đồng thời (160 sinh viên, 40 cán bộ) đọc dữ liệu liên tục 15 phút trên một VM đơn, tiến trình Node.js đơn luồng chiếm trọn 100% một lõi CPU khiến p95 trang khung CTĐT lên 2,07 s và thông lượng dừng quanh 95 req/s — đây là cơ sở thực đo dẫn tới thiết kế mở rộng tải Load Balancer và Instance Pool trình bày ở mục 2.2.3.

***Bảng 14.** Tổng hợp kết quả kiểm thử tự động trên toàn bộ hệ thống*

| Tầng kiểm thử | Công cụ | Quy mô | Kết quả đạt được |
| --- | --- | --- | --- |
| Backend Unit & E2E-spec | Vitest, TypeScript, oxlint | 184 tệp unit (1.977 test) + 36 tệp e2e-spec | 1.977/1.977 unit test đạt (chạy lại ngày 25/12/2026) |
| Frontend Unit & Component | Vitest, Testing Library, Vite | 138 tệp / 845 test | 845/845 đạt (chạy lại ngày 25/12/2026) |
| E2E trình duyệt | Playwright (Chromium) | 20 spec / 396 ca E2E | 391/396 ca tự động đạt (5 ca F-16 kiểm thủ công), đo trước đợt tinh gọn 23/12/2026 |
| Bộ ca kiểm thử tài liệu | Hồ sơ F-01 đến F-25 | 1.011 mã ca đặc tả | Phủ nhóm yêu cầu chức năng và quy tắc nghiệp vụ cốt lõi |
| Kiểm thử tải & Hiệu năng | k6 Load Testing | 200 VU (160 SV + 40 CB) | Đo trước đợt tinh gọn: một VM đạt p95 2,07 s, ~95 req/s (dẫn tới scale-out); /api/auth/me còn 78 ms |

#### 3.4.2. Kiểm chứng phân quyền trên 4 tài khoản thực tế và 2 đợt UAT

Nhóm kiểm tra phân quyền bằng Playwright và REST API trên bốn tài khoản đại diện tại https://ctdt.oguri-lab.io.vn (Bảng 15), có đếm số bản ghi trước và sau khi kiểm thử để chắc chắn dữ liệu vận hành không bị đổi. Không phát hiện rò rỉ dữ liệu chéo khoa hay chéo vai trò.

***Bảng 15.** Kết quả kiểm chứng phân quyền và phạm vi trên bốn tài khoản đại diện*

| Tài khoản | Vai trò | Ngành / CTĐT / HP | Xuất Excel & Hàng đợi duyệt | Lỗi |
| --- | --- | --- | --- | --- |
| demo | R1 (đổi R1–R5) | 58 / 80 / 2.292 | Xuất đủ 2.292 dòng; hàng đợi tách đúng R1→L4, R2→L3, R3→L2, R4→L1 | 0 lỗi |
| 102ntt | R5 (GV CNTT) | 4 / 44 / 10 | Xuất đúng 10 dòng; trả 403 khi mở URL học phần không dạy | 0 lỗi |
| gd.cntt | R3 (đổi R3↔R5) | 1 / 4 / 127 (R5: 15) | Xuất đúng 127 dòng; chỉ duyệt đề xuất ảnh hưởng 4 CTĐT phụ trách | 0 lỗi |
| ldk.dtvt | R2 (Khoa ĐT&TTNT) | 5 / 30 / 504 | Xuất đúng 504 dòng; chặn hoàn toàn dữ liệu Khoa CNTT và /users | 0 lỗi |

Hệ thống qua hai đợt UAT với giảng viên Khoa CNTT, ngày 28/11/2026 và 04/12/2026. Đợt 1 đưa Ban lãnh đạo khoa thành Cấp duyệt 3 và thêm phần tách định hướng chuyên ngành. Đợt 2 có 17 hạng mục, trong đó có đổi tên Phòng Đào tạo và Bảo đảm chất lượng, chuyển Active Role trên Sidebar, 7 khối kiến thức động và miễn duyệt Cấp 2 cho GDĐC, phân công giảng viên chính/phụ, ĐCCT 20 mục 2026, dọn 109 bản ghi nhân sự không hợp lệ hoặc đã nghỉ hưu và ẩn giao diện tiếng Anh, chi tiết xem tại Phụ lục A (Bảng 16).

## KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

### 1. Kết luận

Nhóm đã xây xong và đang vận hành Hệ thống Quản lý Chương trình đào tạo cho Trường Đại học Bách khoa – Đại học Đà Nẵng tại https://ctdt.oguri-lab.io.vn:

- Dữ liệu thật gồm 58 ngành, 80 CTĐT, 2.292 học phần, 7 khối kiến thức và 6.149 phân công giảng viên, lưu trên PostgreSQL 18 (53 bảng).
- 28 module Backend (246 endpoint) và 25 module Web (62 trang), chạy đủ quy trình đề xuất – phê duyệt bốn cấp, duyệt song song, miễn duyệt Cấp 2 cho GDĐC và lưu phiên bản theo kiểu không ghi đè bản cũ.
- ĐCCT 20 mục năm 2026, ma trận CLO – PLO, ma trận Học phần – PLO dạng checkbox và Cây CTĐT phân biệt Tiên quyết, Học trước, Song hành.
- Bản v2.0.0 và v2.1.0 ban hành cùng lúc cho mọi CTĐT dùng chung học phần, đổi được học kỳ hiệu lực, vô hiệu hóa và khôi phục dòng gán khóa có nhật ký, và tách ĐCCT chờ hiệu lực khỏi bản đang dạy.
- Hạ tầng Terraform trên Oracle Cloud có bản scale-out (Load Balancer, 2 máy API, Instance Pool, autoscale) rút ra từ kết quả load test k6, cùng CI/CD tự rollback.
- 1.977 unit test Backend và 845 test Frontend đều đạt ở lần chạy ngày 25/12/2026; 20 spec E2E; 17 hạng mục UAT Đợt 2 đã hoàn thành.

### 2. Hạn chế và hướng phát triển

- **Tích hợp dDUT và SSO:** Nhóm API /api/v1 đã sẵn sàng; bước tiếp theo là để dDUT chính thức gọi API này và bổ sung đăng nhập SSO của Đại học Đà Nẵng.
- **Email nhắc hạn:** Gửi email nhắc hạn duyệt qua máy chủ SMTP chính thức của Trường.
- **Hạ tầng sẵn sàng cao:** Bổ sung PostgreSQL standby cùng bản sao lưu ngoài hệ thống do DB hiện nằm trên VM1.
- **Hỗ trợ kiểm định AUN-QA:** Thêm công cụ rà độ phủ CLO – PLO trong cùng ngành và xuất minh chứng AUN-QA.

## TÀI LIỆU THAM KHẢO

[1] Trường Đại học Bách khoa – Đại học Đà Nẵng, Mẫu Đề cương chi tiết học phần năm 2026 (20 mục chuẩn hóa), Đà Nẵng, 2026.

[2] Trường Đại học Bách khoa – Đại học Đà Nẵng, Cổng thông tin Chuẩn đầu ra và Chương trình đào tạo, https://chuandaura.dut.udn.vn, truy cập ngày 05/12/2026.

[3] ASEAN University Network, Guide to AUN-QA Assessment at Programme Level, Version 4.0, Bangkok, 2020.

[4] Simon Brown, The C4 Model for Visualising Software Architecture, https://c4model.com, truy cập ngày 01/12/2026.

[5] Object Management Group, OMG Unified Modeling Language Specification, Version 2.5.1, https://www.omg.org/spec/UML/2.5.1, truy cập ngày 01/12/2026.

[6] Kamil Myśliwiec, NestJS Framework Documentation (v12), https://docs.nestjs.com, truy cập ngày 05/12/2026.

[7] Prisma Data Inc., Prisma ORM Documentation (v7), https://www.prisma.io/docs, truy cập ngày 05/12/2026.

[8] PostgreSQL Global Development Group, PostgreSQL 18 Documentation – Collation Support & ICU, https://www.postgresql.org/docs/18/, truy cập ngày 05/12/2026.

[9] Meta Platforms Inc., React 19 Official Documentation, https://react.dev, truy cập ngày 05/12/2026.

[10] Ant Group, Ant Design 6 Component Library & AntV G6 Graph Visualization, https://ant.design, truy cập ngày 05/12/2026.

[11] Grafana Labs & Microsoft, k6 Load Testing & Playwright E2E Documentation, https://k6.io/docs và https://playwright.dev, truy cập ngày 05/12/2026.

## PHỤ LỤC

### Phụ lục A. Tổng hợp 17 hạng mục cải tiến sau UAT Đợt 2

***Bảng 16.** Tổng hợp 17 hạng mục phản hồi UAT Đợt 2 đã hoàn thiện*

| Mã | Yêu cầu phản hồi từ UAT | Giải pháp đã triển khai |
| --- | --- | --- |
| UAT2-01 | Chuẩn hóa tên Phòng Đào tạo | Đổi thống nhất thành Phòng Đào tạo và Bảo đảm chất lượng trên toàn bộ UI và CSDL |
| UAT2-02 | Lỗi thu hồi và bổ nhiệm lại Lãnh đạo khoa cùng ngày | Tạo partial unique index RoleAssignment\_active\_unique chỉ ràng buộc bản ghi chưa thu hồi |
| UAT2-03 | Phân công GV chính/phụ và lọc phạm vi chặt | Thêm bảng CourseLecturer N–N; R4 phân công trực tiếp; lọc phạm vi chặt theo R5/R4/Khoa |
| UAT2-04 | Đổi vai trò làm việc cho cán bộ kiêm nhiệm | Thêm activeRoleCode trong phiên và nút chuyển vai trò gọn trên thanh Sidebar |
| UAT2-05 | Khối kiến thức động và miễn duyệt Cấp 2 cho GDĐC | Tạo trang quản lý 7 khối kiến thức chuẩn và cờ requiresDirectorApproval kèm ngoại lệ từng HP |
| UAT2-06 | Đổi Số quyết định, Ngày ký và tải văn bản ký duyệt | Đổi thành Văn bản phê duyệt tùy chọn, Ngày phê duyệt và tải tệp Hiệu trưởng ký tại màn duyệt cuối |
| UAT2-07 | Xem lịch sử điều chỉnh của học phần | Bổ sung tab Lịch sử điều chỉnh ngay trên trang Chi tiết học phần |
| UAT2-08 | Hiển thị toàn bộ ĐCCT tại trang Chi tiết học phần | Nhúng trực tiếp ĐCCT 20 mục và bảng ma trận CLO–PLO Mục 12 có ô chọn CTĐT |
| UAT2-09 | Ma trận học phần – PLO trực quan hơn | Chuyển từ nhập trọng số sang ô đánh dấu checkbox và bổ sung cột Số tín chỉ |
| UAT2-10 | Gán CTĐT hàng loạt cho khóa mới lọc 1 năm | Thêm bộ lọc 1 năm nguồn để nhân bản nhanh danh sách CTĐT năm trước và chọn khóa bằng checkbox |
| UAT2-11 | Sạch mã khóa tên CTĐT và sửa lệch tín chỉ định hướng | Làm sạch 298 tên phiên bản CTĐT dính mã K20xx; tự tăng sortOrder khi tạo định hướng |
| UAT2-12 | Phân biệt mũi tên trên Cây CTĐT | Tiên quyết nét liền đỏ, Học trước nét liền xanh dương, Song hành nét đứt cam, tự cuộn ngang |
| UAT2-13 | Đánh dấu Học phần cốt lõi và xuất Excel thống kê | Bổ sung cờ isCore và API xuất Excel thống kê học phần đúng theo phạm vi vai trò |
| UAT2-14 | Gọn thanh menu quản lý nội bộ | Ẩn nhóm Sinh viên và Xét tốt nghiệp trên sidebar nội bộ; từ bản v2.0.0 gỡ hẳn hai phân hệ này, giữ API dDUT |
| UAT2-15 | Làm sạch dữ liệu giảng viên thật từ kho ĐHBK | Vô hiệu hóa 109 bản ghi nhân sự không hợp lệ/nghỉ hưu, đưa 210 GV về đúng 31 đơn vị, seed 6.149 phân công |
| UAT2-16 | Chuẩn hóa ĐCCT 20 mục 2026 và ẩn UI tiếng Anh | Triển khai đủ 20 mục, bảng CLO 5 cột, Đánh giá 7 cột, Kế hoạch 5 cột; ẩn toàn bộ trường tiếng Anh |
| UAT2-17 | Tối ưu tốc độ phản hồi và hoàn thiện giao diện vận hành | Tối ưu /api/auth/me từ 2.011 ms còn 78 ms; gỡ toàn bộ chuỗi kỹ thuật và thẻ thừa trên UI |

### Phụ lục B. Danh mục nhóm REST API chính

***Bảng 17.** Tổng hợp các nhóm REST API của hệ thống (246 endpoint)*

| Tiền tố URL | Phân hệ phụ trách | Chức năng chính |
| --- | --- | --- |
| /api/auth/\* | Xác thực & Phiên | Đăng nhập, đăng xuất, đổi mật khẩu, thông tin phiên, đổi Active Role |
| /api/users, /api/org-units, /api/subject-groups | Tổ chức & Nhân sự | Quản lý tài khoản, gán vai trò, cây đơn vị, nhóm chuyên môn và thành viên |
| /api/knowledge-blocks, /api/courses | Khối KT & Học phần | Quản lý 7 khối kiến thức, học phần, giảng viên chính/phụ, quan hệ điều kiện và tương đương |
| /api/courses/:id/syllabi/\*, /api/syllabi/\*, /api/clos/\* | ĐCCT 20 mục | Đọc, cập nhật nội dung 20 mục, CLO, kế hoạch tuần, công thức điểm và tệp đính kèm |
| /api/majors, /api/programs/\* | Ngành, CTĐT & Khung | Quản lý ngành, CTĐT, phiên bản, định hướng, nhóm tự chọn, kiểm tra nhất quán, cây CTĐT |
| /api/program-versions/:versionId/plos/\* | Chuẩn đầu ra | Quản lý PLO, ma trận học phần – PLO dạng checkbox và ma trận CLO – PLO |
| /api/change-requests/\* | Đề xuất & Duyệt 4 cấp | Tạo đề xuất, working copy, hàng đợi duyệt, phê duyệt/hoàn trả, ủy quyền, đính kèm |
| /api/programs/:id/versions/:vid/release, /api/cohorts, /api/semesters | Ban hành & Khóa học | Ban hành phiên bản, so sánh hai phiên bản, gán hàng loạt CTĐT theo năm và khóa tuyển sinh, vô hiệu hóa/khôi phục, đổi học kỳ hiệu lực |
| /api/v1/\* | Tích hợp server dDUT | 4 tài nguyên chỉ đọc xác thực bằng X-Api-Key kèm rate limit và IntegrationCallLog |
| /api/reports/\*, /api/operations/\* | Báo cáo & Vận hành | Xuất Excel thống kê, xuất PDF CTĐT, theo dõi sao lưu và /api/health |
