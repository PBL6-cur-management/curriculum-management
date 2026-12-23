# Quản lý phiên bản, lịch gán khóa và cây quan hệ học phần

Phạm vi ngày 23/12/2026 dựa trên BR-22, BR-24, BR-26, F-15, F-16 và yêu cầu khôi phục dòng gán khóa. Duyệt đề cương, công thức và CLO có thể sinh nhiều phiên bản. Cần kiểm tra mỗi chương trình một bản, ghim đúng đề cương, số phiên bản, ngày bắt đầu, tính nguyên tử và lịch sử sinh viên.

1. Ghi nhận trạng thái vô hiệu hóa trên chính dòng CohortVersion. Mỗi lần đổi trạng thái lưu tác nhân, thời điểm, phiên bản và kỳ vào lịch sử trong cùng giao dịch. Giữ liên kết với hồ sơ theo học. So sánh revision của lịch trước khi ghi. Khôi phục chỉ khi không xung đột lịch đang dùng. Dòng đã tắt chỉ có thể khôi phục, không được chỉnh kỳ hoặc gán trùng.
2. Màn quản lý hiện cả hai trạng thái, xác nhận trước thao tác, cho khôi phục ngay tại dòng. Tra cứu áp dụng, nhập sinh viên, gán hàng loạt, báo cáo và công bố chỉ xét lịch có hiệu lực. Không tự ghi lại lịch sử sinh viên. Khi thiếu đề cương lịch sử, chỉ so sánh nội dung đủ bằng chứng.
3. Tái sử dụng cây quan hệ học phần, giữ chiều nguồn và đích, loại quan hệ và đường thao tác chỉnh sửa. Kiểm tra màn nhỏ và học phần nhiều liên kết.
4. Kiểm thử với PostgreSQL và Redis riêng. Bao phủ lịch nhiều mốc, mốc cũ trùng, thao tác đồng thời, quyền trái phạm vi, khôi phục và toàn vẹn hồ sơ. Kiểm tra bản sao trước khi nâng cấp UAT. Dùng Playwright trên UAT ở chế độ chỉ đọc dữ liệu nghiệp vụ. Đối soát tài liệu và sơ đồ với lược đồ đã triển khai.

## Tiếp tục sau khi kiểm tra bản sao

5. Đối chiếu lần trình hiện tại với chương trình và khoa đã duyệt, kể cả trường hợp miễn hợp lệ. Dùng cùng quy tắc chọn bản nền cho định tuyến, xem trước và ghi. Nếu bản nền đã đổi sau khi mở hộp xác nhận thì yêu cầu xem lại. Nếu thiếu bước duyệt thì dừng toàn bộ và liệt kê mã CTĐT.
6. Hiện số chương trình nhân số khóa, ngày bắt đầu sớm nhất và lịch trùng. Gửi rõ danh sách rỗng khi chỉ duyệt nội dung. Trong giao dịch phải kiểm tra lại lịch, giữ nháp độc lập và không công bố đề cương khác khi sao chép.
7. Kiểm thử đổi ngày học kỳ, đính chính khi bản sau đang chờ, lịch sử có nhiều hướng chuyên môn và sinh viên có ngoại lệ. Xác minh lại bằng bộ kiểm thử, trình duyệt và bản sao. Không thực hiện duyệt hoặc gán thật trên UAT.
8. Bổ sung tìm kiếm không dấu trên sơ đồ đông liên kết. Kiểm tra khi đổi trang, tìm mã học phần và chuyển về danh sách đầy đủ. Đối chiếu quyền endpoint đổi trạng thái và chạy thử luồng duyệt bị chặn qua giao diện.
