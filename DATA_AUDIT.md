# Đối soát dữ liệu đào tạo UAT ngày 23/12/2026

Mốc kiểm kê là giao dịch đồng bộ lúc 11h58 giờ Việt Nam trên [UAT](https://ctdt.oguri-lab.io.vn). Có 69 bảng trong schema public, kể cả bảng rỗng. Số phiên, thông báo và nhật ký có thể thay đổi sau mốc này.

## Kết quả cần biết trước buổi demo

- **CNTT-KS-CNPM 3.0** có 83 học phần, 157 TC bắt buộc và 23 TC tự chọn, khớp 180 TC. Dùng học phần 1020252 để xem đề cương và mục 12. Phân công chính hiện là tài khoản demo, được giữ từ trước.
- **CNTT-KS-K26, khung 1024042** tăng từ 13 lên 94 học phần trong 9 kỳ. Nguồn có 96 dòng, trùng 1023650 và 1023990. Ưu tiên dòng có STT. Trường khai báo 150 TC, riêng nhóm đánh dấu bắt buộc đã cộng thành 175 TC. Quy tắc suy luận tự chọn cho ra thêm 7 TC. Cần đối chiếu cấu trúc hướng trước khi xác nhận tổng 182 TC trên màn hình.
- **4130311 cần 4130501** còn 59 khung thiếu học phần nguồn ngay tại trường. Trong đó 35 khung yêu cầu học trước, gồm 1211015, và 24 khung yêu cầu tiên quyết, gồm 1024007. Giữ nguyên điều kiện, không tự thêm học phần hay gán tương đương.
- **Khung 1211016** tách hai danh sách “Chọn 1 trong 2” ở mỗi kỳ 8 và 9, khớp 150 + 10 = 160 TC. Khung KTMT 1065008 có hai hướng đều khớp 149 + 31 = 180 TC sau gộp nhóm liên kỳ. ĐTVT 1064023 và 1064033 mỗi hướng khớp 161 + 19 TC sau phục hồi học phần bắt buộc theo hướng.
- **DX-2026-0126** đã mở xem trước. Số chương trình bị ảnh hưởng tăng từ 24 lên 35 sau khi nhập. Cảnh báo được hiển thị, không có thao tác duyệt hay ban hành thật trong bài thử.

## Cách đọc số liệu

“Trước” và “Sau” đếm trực tiếp trong cùng giao dịch. “Thêm”, “Sửa”, “Xóa” đếm bản ghi thực sự thay đổi. 59 liên kết đề cương được gắn trên dòng học phần mới nên chỉ tính vào cột thêm. Dấu — ở cột cuối nghĩa là không ghi vào bảng đó trong đợt này. Mô tả nguồn cũ dựa trên chức năng bảng, script khởi tạo và dữ liệu sẵn có. Không thể xác định nguồn từng dòng cũ nếu thiếu dấu vết. Số lượng trong bảng không chứng nhận mọi bản ghi là dữ liệu chính thức của trường.

| Bảng | Trước | Thêm | Sửa | Xóa | Sau | Dữ liệu đã có và nguồn có thể xác định | Nguồn đợt này |
|---|---:|---:|---:|---:|---:|---|---|
| `AcademicResult` | 209.524 | 0 | 0 | 0 | 209.524 | Kết quả từng học phần theo sinh viên và học kỳ. Seed DUT xử lý điểm từ tmDiemkyhoc và tmDiemTK. Kịch bản sinh viên demo cũng tạo điểm mẫu. | — |
| `AcademicResultChange` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Hệ thống lưu giá trị trước và sau mỗi lần thay đổi kết quả học tập. | — |
| `ApprovalDelegation` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Ứng dụng lưu người ủy quyền, người nhận, phạm vi và thời hạn ủy quyền duyệt. | — |
| `ApprovalLevelConfig` | 4 | 0 | 0 | 0 | 4 | Seed nền từ approval-levels.ts quy định tên cấp duyệt và vai trò chịu trách nhiệm ở từng cấp. | — |
| `ApprovalReminderDispatch` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Hệ thống ghi nhận lần nhắc duyệt theo vòng trình, cấp và người nhận để tránh gửi trùng. | — |
| `ApprovalStep` | 212 | 0 | 0 | 0 | 212 | Hệ thống tạo bước xử lý theo vòng trình và cấp duyệt. Kịch bản demo cũng chạy luồng này, chưa phân biệt được từng lượt duyệt. | — |
| `AssessmentCLOMapping` | 14.614 | 0 | 0 | 0 | 14.614 | Seed đề cương tạo liên kết mẫu giữa thành phần đánh giá và CLO theo trọng số. Chưa có căn cứ xác nhận ma trận chính thức. | — |
| `AssessmentComponent` | 6.158 | 0 | 0 | 0 | 6.158 | Thành phần và trọng số đánh giá trong đề cương. Seed dùng công thức điểm DUT nếu đọc được, nếu thiếu thì dùng công thức mẫu. | — |
| `CLO` | 6.894 | 0 | 0 | 0 | 6.894 | Chuẩn đầu ra học phần theo đề cương. Seed tạo từ mẫu gắn với tên học phần, chưa xác minh nội dung chính thức. | — |
| `CLOPLOMapping` | 92.284 | 0 | 0 | 0 | 92.284 | Seed tạo ma trận minh họa liên kết CLO với PLO theo các học phần trong khung. Chưa xác minh liên kết chính thức. | — |
| `ChangeItem` | 17 | 0 | 0 | 0 | 17 | Chi tiết thay đổi trước và sau trong đề xuất, do người soạn hoặc hệ thống lập. Chưa phân biệt dữ liệu demo với thao tác khác. | — |
| `ChangeRequest` | 16 | 0 | 0 | 0 | 16 | Hồ sơ đề xuất thay đổi và trạng thái xử lý. Có kịch bản demo-change-requests.mjs tạo qua API, chưa xác định nguồn từng hồ sơ. | — |
| `ChangeRequestCohort` | 42 | 0 | 0 | 0 | 42 | Các khóa được đề nghị áp dụng trong hồ sơ thay đổi. Phát sinh từ luồng đề xuất, chưa xác định hồ sơ nào là demo. | — |
| `ChangeRequestDocument` | 7 | 0 | 0 | 0 | 7 | Thông tin tệp người dùng tải lên trong quy trình đề xuất và duyệt, như tờ trình hoặc quyết định. Chưa xác minh nguồn từng tệp. | — |
| `Cohort` | 21 | 2 | 0 | 0 | 23 | Khóa tuyển sinh theo năm. Seed DUT suy ra năm từ mã kỳ của khung hoặc kỳ nhập học, các khóa ngoài phạm vi nguồn cần đối chiếu. | Suy từ năm bắt đầu kỳ. |
| `CohortVersion` | 311 | 759 | 0 | 0 | 1.070 | Khóa áp dụng phiên bản CTĐT từ một học kỳ. Seed suy theo khung và kỳ hiệu lực, có cả liên kết minh họa. Ứng dụng cũng hỗ trợ gán khóa. | Chỉ thêm khi có kỳ nguồn và chưa có xung đột chương trình–khóa. |
| `Comment` | 13 | 0 | 0 | 0 | 13 | Ý kiến trao đổi trên đề xuất do tài khoản ứng dụng ghi. Chưa phân biệt nhận xét demo với nghiệp vụ thực tế. | — |
| `Course` | 2.292 | 5.920 | 4 | 0 | 8.212 | Danh mục học phần dùng chung. Seed đọc mã, tên và tín chỉ từ tmHocPhan, có suy luận đơn vị phụ trách và phân loại khối kiến thức. | tmHocPhan, bổ sung mã ngoài khung, phân loại khối theo quy tắc, sửa TC. |
| `CourseLecturer` | 6.149 | 7.267 | 0 | 0 | 13.416 | Phân công giảng viên theo học phần. fix-real-data.ts dùng tmHocphanGV và có gán luân phiên cho học phần CNTT thiếu nguồn. | tmHocphanGV hai nguồn và lớp kỳ 2610. Chỉ bổ sung đồng giảng. |
| `CoursePLOMapping` | 46.141 | 0 | 0 | 0 | 46.141 | Mức đóng góp của học phần vào PLO. Seed tạo ma trận minh họa theo quy tắc chọn PLO cho từng dòng khung. | — |
| `CourseRelation` | 2.731 | 10.059 | 0 | 0 | 12.790 | Quan hệ điều kiện giữa các học phần trong danh mục chung. Seed tổng hợp điều kiện từ các khung, chọn loại quan hệ và lọc chu trình. | Tổng hợp điều kiện theo tần suất, giữ cặp cũ, tránh chu trình. |
| `CurriculumItem` | 21.979 | 104.937 | 164 | 0 | 126.916 | Học phần và kỳ dự kiến trong từng phiên bản CTĐT. Seed lấy từ tmKhungCT, có xử lý tự chọn và dựng thêm khung minh họa. | tmKhungCT, giữ ID cũ, gắn 59 bản đề cương đã có theo thời điểm. |
| `CurriculumRequisite` | 17.131 | 77.705 | 0 | 21 | 94.815 | Điều kiện học phần theo từng khung. Seed ánh xạ tmHocphanDK, có đơn giản hóa điều kiện lựa chọn và tạo dữ liệu cho khung minh họa. | tmHocphanDK đúng mã khung. Thay tập điều kiện sai, đếm riêng xóa và thêm. |
| `ElectiveGroup` | 742 | 2.624 | 107 | 5 | 3.361 | Nhóm tự chọn và yêu cầu tối thiểu trong khung. Seed suy từ ghi chú, cờ tự chọn và tín chỉ theo kỳ, có nhóm minh họa. | Ghi chú, STT và tmKhungTC. Tách nhóm trùng tên, gộp nhóm liên kỳ khi có căn cứ. |
| `EquivalentCourseGroup` | 8 | 0 | 0 | 0 | 8 | Nhóm học phần được công nhận tương đương trong ứng dụng. Chưa có bằng chứng xác định nguồn các nhóm hiện hữu. | — |
| `GraduationAudit` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Hệ thống lưu kết quả và căn cứ của mỗi lần xét tốt nghiệp. | — |
| `GraduationAuditContext` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Hệ thống nhóm các lần xét theo sinh viên, CTĐT và học kỳ, đồng thời trỏ tới lần xét gần nhất. | — |
| `GraduationBatch` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Hệ thống quản lý phạm vi và tiến độ của đợt xét tốt nghiệp hàng loạt. | — |
| `GraduationBatchItem` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Hệ thống theo dõi trạng thái xử lý và kết quả của từng hồ sơ trong đợt xét tốt nghiệp. | — |
| `GraduationReauditTask` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Hệ thống lập tác vụ xét lại hồ sơ tốt nghiệp bị ảnh hưởng khi kết quả học tập thay đổi. | — |
| `GraduationResultChangeReceipt` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Hệ thống ghi nhận đã tiếp nhận thay đổi kết quả học tập và số hồ sơ cần xét lại. | — |
| `ImportBatch` | 7 | 0 | 0 | 0 | 7 | Nhật ký các đợt nhập tệp qua ứng dụng, gồm loại dữ liệu, trạng thái và lỗi. Chưa xác minh xuất xứ các tệp đã nhập. | — |
| `ImportBatchFile` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Ứng dụng lưu tạm nội dung tệp nhập theo đợt và thời hạn lưu. | — |
| `IntegrationCallLog` | 60 | 0 | 0 | 0 | 60 | Nhật ký yêu cầu API tích hợp do hệ thống ghi, gồm trạng thái và thời gian xử lý. Chưa xác định nguồn gọi thực tế hay thử nghiệm. | — |
| `IntegrationClient` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Ứng dụng quản lý các hệ thống khách được cấp quyền gọi API tích hợp. | — |
| `IntegrationRateWindow` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Hệ thống đếm lượt gọi API theo từng ứng dụng khách và khoảng thời gian để giới hạn tần suất. | — |
| `KnowledgeBlock` | 7 | 0 | 0 | 0 | 7 | Danh mục khối kiến thức dùng phân loại học phần, do seed nền khởi tạo từ knowledge-blocks.ts. | — |
| `Major` | 58 | 4 | 0 | 0 | 62 | Danh mục mã và tên ngành theo bậc đào tạo. Seed nền dùng danh mục ngành quốc gia trong majors.ts, chưa đối chiếu từng dòng hiện hữu. | Bổ sung bốn mã bằng Kyhieu và tên ngành trường. |
| `Notification` | 83 | 0 | 0 | 0 | 83 | Thông báo trong ứng dụng do sự kiện nghiệp vụ tạo cho người nhận. Chưa phân biệt sự kiện demo với hoạt động khác. | — |
| `NotificationEmailDelivery` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Hệ thống theo dõi trạng thái, thời điểm và lỗi gửi thông báo qua email. | — |
| `NotificationPreference` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Ứng dụng lưu tùy chọn nhận thông báo qua email của từng người dùng. | — |
| `OrgUnit` | 31 | 30 | 0 | 0 | 61 | Cơ cấu đơn vị quản lý tài khoản và học phần. Seed nền tạo đơn vị gốc, seed DUT bổ sung từ tmDonVi và chuẩn hóa mã. | tmDonVi, chuẩn hóa tên và loại đơn vị. |
| `PLO` | 2.381 | 0 | 0 | 0 | 2.381 | Chuẩn đầu ra CTĐT theo phiên bản. Seed bổ sung dùng mẫu theo ngành, kịch bản demo cũng tạo PLO minh họa. Chưa xác minh bản chính thức. | — |
| `Permission` | 45 | 0 | 0 | 0 | 45 | Danh mục quyền thao tác của ứng dụng, do seed phân quyền khởi tạo từ permission-catalog.ts. | — |
| `Program` | 80 | 1.315 | 0 | 0 | 1.395 | Danh mục CTĐT. Seed nhóm các khung tmNganh theo quy tắc nội bộ và tạo thêm CTĐT minh họa định hướng CNTT-CN-DH. | Mã nội bộ DUT-F- theo khung chưa có liên kết chắc chắn với CTĐT cũ. |
| `ProgramDirectorAssignment` | 74 | 0 | 0 | 0 | 74 | Phân công giám đốc CTĐT phục vụ định tuyến duyệt. Script demo và seed bổ sung gán tài khoản mẫu, chưa xác minh bổ nhiệm thực tế. | — |
| `ProgramEnrollment` | 6.600 | 0 | 0 | 0 | 6.600 | Ghi danh sinh viên vào CTĐT, khóa và phiên bản. Seed ánh xạ từ mã khung DUT, có thể chọn phiên bản dự phòng. Demo cũng tạo ghi danh. | — |
| `ProgramTrack` | 96 | 0 | 22 | 0 | 96 | Định hướng trong phiên bản CTĐT. Seed tách hướng từ ghi chú khung và tạo thêm các hướng minh họa cho CNTT-CN-DH. | Cập nhật tín chỉ định hướng ĐTVT và KTMT. |
| `ProgramVersion` | 299 | 1.315 | 90 | 0 | 1.614 | Phiên bản CTĐT theo khung và kỳ hiệu lực. Seed có suy luận kỳ và trạng thái, có cả phiên bản demo. Cần đối chiếu quyết định ban hành riêng. | tmNganh, tmKhungCT. Trạng thái suy ra từ kỳ và cờ nguồn. |
| `Role` | 8 | 0 | 0 | 0 | 8 | Danh mục vai trò nghiệp vụ dùng để phân quyền, do seed nền khởi tạo từ roles.ts. | — |
| `RoleAssignment` | 157 | 0 | 0 | 0 | 157 | Gán vai trò cho tài khoản theo phạm vi và thời hạn. Seed nền, seed DUT và demo đều có thể cấp vai trò, chưa xác minh từng phân công. | — |
| `RolePermission` | 127 | 0 | 0 | 0 | 127 | Ánh xạ vai trò với quyền thao tác do seed phân quyền thiết lập theo cấu hình ứng dụng. | — |
| `SchoolClassMirror` | 50.270 | 61.285 | 0 | 0 | 111.555 | Bản sao lớp học phần liên kết học phần và học kỳ. tmLopHP là nguồn đối chiếu dự kiến, chưa xác minh nguồn nạp của các dòng hiện hữu. | tmLopHP, trùng khóa nguồn giữ nguyên. |
| `SchoolReferenceMapping` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Cấu hình đồng bộ ánh xạ mã khóa, CTĐT, học kỳ và học phần từ nguồn sang mã nội bộ. | — |
| `SchoolSyncConfiguration` | 1 | 0 | 0 | 0 | 1 | Cấu hình nguồn, chế độ và lịch đồng bộ do ứng dụng quản lý. Chưa xác minh cấu hình hiện hữu được tạo mặc định hay chỉnh thủ công. | — |
| `Semester` | 58 | 6 | 6 | 0 | 64 | Lịch học kỳ. Seed ưu tiên ngày từ DHBK_CDS.tmKehoach rồi tmProxDUT.tmKehoach, đánh dấu ngày ước lượng khi thiếu. Kỳ ngoài nguồn cần đối chiếu. | tmKehoach và mốc ước lượng có cờ. |
| `Student` | 6.217 | 0 | 0 | 0 | 6.217 | Hồ sơ sinh viên, khóa và tình trạng học tập. Seed DUT dùng bản sao dữ liệu trường, kịch bản demo cũng tạo hồ sơ mẫu. Chưa phân loại từng dòng. | — |
| `StudentCredentialDelivery` | 4 | 0 | 0 | 0 | 4 | Ứng dụng quản lý việc bàn giao thông tin đăng nhập sinh viên theo đợt nhập và hạn tải. Chưa xác định nguồn từng đợt. | — |
| `SubjectGroup` | 12 | 0 | 0 | 0 | 12 | Nhóm chuyên môn quản lý học phần và tham gia duyệt. Seed DUT tạo nhóm tạm, script demo và seed bổ sung dựng nhóm mẫu. | — |
| `SubjectGroupMember` | 517 | 0 | 0 | 0 | 517 | Thành viên và điều phối viên nhóm chuyên môn. Seed có gán nhóm theo đơn vị hoặc phân công dạy và dùng điều phối viên mẫu. | — |
| `Syllabus` | 2.298 | 0 | 0 | 0 | 2.298 | Đề cương theo học phần và phiên bản. Seed ghép nội dung có sẵn từ tmHocPhan với phần mẫu khi thiếu. Chưa xác nhận bản ban hành chính thức. | — |
| `SyllabusAttachment` | 1 | 0 | 0 | 0 | 1 | Thông tin tệp đính kèm đề cương do ứng dụng quản lý. Chưa xác minh xuất xứ và tính chính thức của tệp hiện hữu. | — |
| `SyncConflict` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Hệ thống ghi chênh lệch hồ sơ sinh viên hoặc kết quả học tập và nguồn được chọn khi đồng bộ. | — |
| `SyncLog` | 0 | 0 | 0 | 0 | 0 | Trống ở mốc ban đầu. Hệ thống ghi trạng thái, thời gian và kết quả từng lần đồng bộ dữ liệu trường. | — |
| `User` | 475 | 722 | 0 | 0 | 1.197 | Tài khoản đăng nhập nội bộ. Seed nền tạo quản trị viên, seed DUT dùng hồ sơ giảng viên, các script demo tạo thêm tài khoản mẫu. | tmHosoGV, chỉ mã, tên nghề nghiệp và đơn vị. Không nhập liên hệ hay mật khẩu trường. |
| `WeeklyContent` | 28.372 | 0 | 0 | 0 | 28.372 | Nội dung giảng dạy theo tuần của đề cương. Seed lấy từ tmHocPhanLT khi có và tạo lịch mẫu khi thiếu. | — |
| `WeeklyContentCLO` | 28.372 | 0 | 0 | 0 | 28.372 | Liên kết nội dung từng tuần với CLO. Seed tự phân bổ theo thứ tự tuần và CLO để minh họa, chưa xác minh phân bổ chính thức. | — |
| `_prisma_migrations` | 29 | 0 | 0 | 0 | 29 | Nhật ký kỹ thuật do Prisma Migrate quản lý để theo dõi các lần áp dụng thay đổi lược đồ. | — |
| `session` | 4 | 0 | 0 | 0 | 4 | Phiên đăng nhập do express-session lưu trong PostgreSQL qua connect-pg-simple. Chưa phân biệt phiên thử nghiệm với sử dụng thực tế. | — |

## Nguồn và giới hạn đối soát

- Đọc các cột đào tạo từ tmProxDUT, đối chiếu DATA_GVien1 và lịch DHBK_CDS. Bản trích trực tiếp có 8.218 học phần, 1.836 dòng ngành và khung, 126.321 dòng khung và 102.244 dòng điều kiện. Chỉ 1.607 mã khung có dòng học phần. Trong đó 292 khớp phiên bản cũ, 1.315 có mã nội bộ riêng để tránh nhập nhầm vào CTĐT khác. Vì vậy 1.395 mã CTĐT trong ứng dụng không tương đương 1.395 ngành độc lập.
- 8.221 mã học phần sau hợp nhất hai nguồn. 10 mã chưa xác minh chủ quản nên không thêm, một mã ngoài tập đã có sẵn. Có 610 trường hợp suy đơn vị theo tiền tố. Việc phân khối và loại học phần dựa vào quy tắc trích xuất, cần khoa xác nhận. Có 32 khung chưa xác định mã ngành quốc gia và 490 khung dùng tiền tố để suy đơn vị khi thiếu căn cứ trực tiếp.
- 237 khung thiếu kỳ bắt đầu. Giữ liên kết sẵn có, để 193 bản mới ở nháp. Trạng thái mới theo InUse và dấu hiệu NoUse, kỳ hiệu lực lấy từ KyBDau. Dùng ngày đầu kỳ cho trường thời gian phát hành kỹ thuật của bản đã có kỳ, không suy số quyết định hoặc ngày ký. 56 liên kết khung với K2026 kỳ 2610 gồm các liên kết đã có. K2027 và K2028 là dữ liệu UAT có sẵn. Ngày kỳ 2710 chuyển từ 03/12/2026 sang 02/08/2027 theo quy ước thứ Hai đầu tháng 8 và có cờ ước tính. 1111, 1630, 1830 chưa ánh xạ chắc chắn. 425 dòng lớp không đủ điều kiện liên kết.
- 1.607 khung khớp 126.322 dòng đích, có dòng theo hướng riêng và ba dòng cũ giữ liên kết ở 1024046, 1239001. Khung 1024046 có dòng kỳ 10 dù trường khai báo 9 kỳ. Dùng 10 để hiện đủ dữ liệu. Không thay đổi đề xuất hoặc tạo PLO, CLO, đề cương hay chữ ký mới.
- Có **1.049 phiên bản** lệch ít nhất một thành phần tín chỉ khi tính phần chung cộng từng hướng, gồm 579 đang áp dụng, 385 lịch sử và 85 nháp. Có **99 phiên bản** có nhóm không đủ số môn hoặc TC khả dụng. Hai tập có thể giao nhau. Cần đối chiếu các ghi chú nhiều quy tắc, định hướng và khung chưa hoàn thiện. Không tự cân bằng để tắt cảnh báo.
- Có 356 điều kiện mà môn nguồn ngoài khung trên 171 phiên bản. Bỏ qua 4.569 dòng thiếu môn đích, 25 dòng không hợp lệ và 1.828 dòng trùng. Hai điều kiện có cờ Hoac cần giữ để đối chiếu vì mô hình hiện hành không biểu diễn lựa chọn OR. 491 cặp có nhiều loại giữa các khung. Ở danh mục dùng loại phổ biến nhất cho cặp mới, ưu tiên tiên quyết khi đồng hạng, bỏ 5 cạnh tạo vòng. Từng khung giữ điều kiện riêng.
- Nguồn không chỉ rõ giảng viên chính. Giữ phân công chính cũ, kể cả dữ liệu minh họa, không chỉ định chính ngẫu nhiên. Lọc hồ sơ ảo, nghỉ hưu, thiếu bằng chứng và tài khoản bị vô hiệu hóa. Còn 2.392 cặp dạy chưa đủ căn cứ. 722 tài khoản mới không có email, không cấp vai trò thủ công, dùng mật khẩu ngẫu nhiên riêng không bàn giao, buộc đổi trước khi sử dụng. Chưa xác nhận từng dòng nhân sự với khoa.
- 6.217 hồ sơ sinh viên và 209.524 kết quả học tập đã tồn tại trước lần nhập. Không bổ sung, sửa hoặc sao chép các bản ghi này từ nguồn trường trong đợt này. Không đưa nội dung hồ sơ, điểm, liên hệ riêng hay khóa truy cập vào báo cáo. Tài khoản demo bị giới hạn truy cập dữ liệu cá nhân và quản trị tài khoản.

## Kiểm chứng

Đã sao lưu và thử khôi phục trước ghi. Đối chiếu 19 bảng liên quan trước nhập. Giao dịch trên bản sao chạy lại cùng gói với 0 thay đổi. Trên UAT, số dòng trước, thay đổi và sau khớp với bản thử. Không phát hiện điều kiện trỏ đến học phần hoặc dòng khung không tồn tại, nhóm sai phiên bản, trùng giảng viên chính hoặc gán sai năm trong liên kết khóa mới. Các cảnh báo nghiệp vụ nêu trên vẫn cần xử lý riêng.
