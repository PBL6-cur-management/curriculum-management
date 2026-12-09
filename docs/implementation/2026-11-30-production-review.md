# Rà soát production và phản hồi giao diện — 30/11/2026

## Phạm vi và nguồn

Đối chiếu REQUIREMENTS.md, code hiện tại và GET trên production bằng tài khoản demo. Không sửa dữ liệu production. Báo cáo HTML tiếng Việt, SVG theo architecture-diagram-drawer, mở offline theo answer-me-by-html.

## Thực hiện

1. Ghi bằng chứng HTTP cho URL programs với status=ALL, các danh mục và màn hình nhạy cảm.
2. Chuẩn hóa ALL tại biên trang programs; kiểm thử hồi quy URL từ majors, lọc và phân trang.
3. Gom thao tác ngành vào menu dọc có icon; cho phép thu/mở sidebar; thống nhất bộ lọc danh mục, tăng khả năng đọc dropdown, cho bảng chương trình xuống dòng.
4. Giảm nhiễu kiểm tra lịch: cùng kỳ không cảnh báo, kỳ sau vẫn cảnh báo; không đổi engine đăng ký hay che thiếu tín chỉ. Ghi quyết định vào nguồn yêu cầu.
5. Đối chiếu các luồng học phần, ngành, CTĐT, khung, phiên bản, khóa/học kỳ, sinh viên/chuyển CTĐT, nhập điểm, điều kiện đăng ký, tốt nghiệp và phân quyền. Phân biệt chứng cứ production, code, và phần chưa kiểm chứng.
6. Sinh báo cáo HTML có sơ đồ, phạm vi kiểm tra, phát hiện và ma trận kiểm thử còn thiếu.

## Xác minh

Frontend: build, lint, tests liên quan programs/majors/courses. Backend: typecheck, lint, curriculum-warnings và các bộ nghiệp vụ nhạy cảm. Rasterize và xem sơ đồ; kiểm báo cáo ở màn hình desktop. Không suy kết quả GET thành đã kiểm chứng transaction ghi/queue/phân quyền đa tài khoản.

## Viết lại theo góc nhìn người vận hành

Theo phản hồi tiếp theo của người dùng: thay báo cáo nhiều thuật ngữ kỹ thuật bằng các quyết định nghiệp vụ, ví dụ môn 3 TC đổi 4 TC, ai bị ảnh hưởng và từ khi nào. Vẽ các nhánh được phép/bị chặn, chờ hiệu lực/ngoại lệ và trả sửa; không thêm mũi tên không có căn cứ.

Đối chiếu thêm cơ chế giữ tên/tín chỉ/đề cương của bản ban hành; danh mục cập nhật ngay sau duyệt; loại học phần/tương đương còn dùng chung trong xét; quyền cho phép kỳ đã bắt đầu và lựa chọn tự đánh dấu ở màn duyệt; đính chính chuyển khóa; tạo bản mới cho nhiều CTĐT có thể bỏ qua CTĐT còn lỗi. Chỉ sửa báo cáo và bộ sinh hình, không sửa quy tắc ứng dụng. Chạy lại 7 file test liên quan: 110 passed; không cộng số này vào các lượt trước vì có trùng phạm vi.
