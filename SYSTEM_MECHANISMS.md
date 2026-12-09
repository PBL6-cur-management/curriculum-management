# Cơ chế Kiến trúc, Xác thực và Phân quyền Hệ thống Quản lý CTĐT

Tài liệu kỹ thuật tóm lược toàn bộ cơ chế cốt lõi của hệ thống phục vụ vận hành và trả lời câu hỏi Hội đồng bảo vệ đồ án PBL6.

---

## 1. Web và App Mobile có dùng chung API và cơ chế xác thực không?

**Có.** Cả ứng dụng Web (`source/frontend` — React 19) lẫn ứng dụng di động mô phỏng dDUT (`dut-curiculum-app` — Flutter) đều gọi trực tiếp cùng một máy chủ Backend NestJS tại `https://ctdt.oguri-lab.io.vn/api` và dùng **chung một cơ chế xác thực Session-based Cookie**.

Bên cạnh đó, hệ thống tách riêng một không gian đường dẫn thứ hai cho kịch bản tích hợp máy chủ – máy chủ với hệ thống dDUT chính thức của Trường trong tương lai:

| Không gian API | Đối tượng gọi | Cơ chế xác thực | Middleware Session |
|---|---|---|---|
| `/api/*` | Web nội bộ (R1–R5), Cổng SV Web (R6), App Mobile mô phỏng `dut-curiculum-app` (R6) | **Session-based HttpOnly Cookie** + CSRF Header | Bật (`express-session` + PostgreSQL) |
| `/api/v1/*` (F-21) | Máy chủ dDUT chính thức của Trường (server-to-server, chỉ đọc 6 tài nguyên) | **API Key** (`X-Api-Key`) + giới hạn tốc độ (429) + ghi log `IntegrationCallLog` | **Tắt hoàn toàn** (`isDdutPath` bỏ qua session trong `app.setup.ts`) |

- **Trên Web (React):** Trình duyệt tự lưu cookie `HttpOnly` từ phản hồi `POST /api/auth/login` và tự đính kèm cookie trên mọi yêu cầu `fetch(..., { credentials: 'include' })`. JavaScript phía trình duyệt không thể đọc được cookie này.
- **Trên App Mobile (Flutter `dut-curiculum-app`):** Thư viện `Dio` gắn `CookieManager(PersistCookieJar)` lưu cookie phiên xuống thư mục cục bộ của ứng dụng, kèm `CsrfInterceptor` tự động gắn header `x-requested-with: XMLHttpRequest` cho các yêu cầu ghi (`POST`/`PATCH`/`DELETE`), tái sử dụng trọn vẹn API `/api/auth/*`, `/api/portal/*` và `/api/students/*` mà không cần tạo cơ chế đăng nhập thứ hai.

---

## 2. Cơ chế xác thực hiện tại: Session-based Cookie (Stateful)

Hệ thống **không sử dụng JWT (Stateless)** mà sử dụng **Session-based Cookie (Stateful)** được cấu hình tại `source/backend/src/shared/session/session-store.service.ts` và `source/backend/src/shared/auth/authenticated.guard.ts`.

### 2.1. Cách hoạt động từng bước

1. **Đăng nhập (`POST /api/auth/login`):**
   - Người dùng gửi `username` và `password` kèm header `x-requested-with: XMLHttpRequest`.
   - Backend kiểm tra tài khoản ở trạng thái `ACTIVE`, đối chiếu mật khẩu đã băm (`PasswordModule`), sau đó khởi tạo một dòng phiên mới lưu vào bảng `"Session"` trong PostgreSQL thông qua `connect-pg-simple`.
   - Trong bản ghi phiên lưu phía máy chủ (`request.session`), hệ thống lưu `userId`, `lastActivityAt` và `activeRoleCode` (mặc định là vai trò có thẩm quyền cao nhất của tài khoản theo thứ tự `R1 → R2 → R3 → R4 → R5 → R6`).
   - Máy chủ trả về phản hồi kèm header `Set-Cookie` chứa **Session ID đã ký bằng `SESSION_SECRET`** (không chứa dữ liệu người dùng hay danh sách quyền) với các thuộc tính bảo mật:
     - `httpOnly: true` — chặn JavaScript đọc cookie, phòng chống đánh cắp phiên qua XSS.
     - `sameSite: 'lax'` — chặn gửi cookie từ các yêu cầu ghi xuyên miền.
     - `secure: true` (ở môi trường production) — chỉ truyền qua HTTPS TLS.
     - `rolling: true`, `maxAge: 60 phút` — trượt hạn cookie theo hoạt động.
2. **Mỗi yêu cầu kế tiếp:**
   - Trình duyệt (hoặc `CookieManager` trên Flutter) gửi cookie chứa Session ID lên máy chủ.
   - `express-session` xác minh chữ ký cookie, tra bảng `"Session"` trong PostgreSQL để khôi phục `request.session`.
   - `AuthenticatedGuard` kiểm tra 3 điều kiện bắt buộc:
     1. Có `request.session.userId` hay không.
     2. Đồng hồ không hoạt động thực (`now - request.session.lastActivityAt > 60 phút`): nếu quá hạn thì hủy phiên ngay lập tức (`endSession`) và trả `401 SESSION_REQUIRED`. (Các yêu cầu polling thụ động gắn `@PassiveRequest()` không làm mới đồng hồ này, tránh tình trạng phiên sống mãi khi người dùng bỏ máy.)
     3. Truy vấn bảng `User` kiểm tra tài khoản vẫn còn tồn tại và có `status === ACTIVE`. Nếu tài khoản vừa bị R1 khóa 1 giây trước, phiên bị đá văng ngay lập tức.
3. **Chống tấn công CSRF (`CsrfGuard`):**
   - Mọi phương thức không an toàn (khác `GET`, `HEAD`, `OPTIONS`) bắt buộc có header `x-requested-with: XMLHttpRequest`. Vì trình duyệt không cho phép biểu mẫu HTML chéo miền tự đặt custom header mà không vượt qua CORS preflight, cơ chế này kết hợp `SameSite=Lax` khóa chặt nguy cơ CSRF.
4. **Đăng xuất (`POST /api/auth/logout`):**
   - Backend xóa ngay dòng phiên tương ứng trong bảng `"Session"` của PostgreSQL và xóa cookie phía client.

### 2.2. Vì sao không dùng JWT? So sánh Lợi – Hại (Session Stateful vs JWT Stateless)

Đúng là **Session-based Cookie là Stateful (có trạng thái ở máy chủ)**, còn **JWT thuần là Stateless (không lưu trạng thái ở máy chủ)**.

| Tiêu chí | Session-based Cookie (Stateful — đang dùng) | JWT (Stateless) |
|---|---|---|
| **Thu hồi quyền / khóa tài khoản tức thì** | **Cực mạnh.** Khi R1 khóa tài khoản, thu hồi vai trò lãnh đạo khoa hay buộc đổi mật khẩu, phiên cũ bị vô hiệu hóa ngay ở request kế tiếp. | **Khó.** Access token vẫn hợp lệ cho đến khi hết hạn trừ khi dựng thêm danh sách đen (blacklist) trên Redis — lúc đó thực chất lại quay về stateful. |
| **Chuyển vai trò làm việc (Active Role)** | **Rất gọn.** Chỉ cần cập nhật `session.activeRoleCode` trên DB trong `POST /api/auth/active-role`, không cần cấp lại cặp access/refresh token. | Phải phát hành lại JWT mới mỗi lần đổi vai trò, phức tạp hơn khi quản lý token cũ còn hạn. |
| **Bảo mật chống XSS** | **An toàn hơn** vì `HttpOnly` cookie không thể bị JS đọc; dữ liệu quyền không bao giờ lộ ra phía client. | Nếu lưu ở `localStorage` dễ bị XSS đánh cắp; nếu đưa JWT vào `HttpOnly` cookie thì vẫn cần chống CSRF tương tự session. |
| **Chi phí tra cứu mỗi request** | Cần 1 truy vấn nhẹ theo khóa chính `sid` trên bảng `"Session"` (hoặc Redis) mỗi request. | Không cần tra DB cho bước xác thực chữ ký (nhưng với hệ thống cần kiểm tra quyền động, vẫn phải đọc DB hoặc cache). |
| **Khả năng mở rộng ngang (Horizontal Scale)** | Mở rộng tốt vì phiên lưu tập trung trong PostgreSQL (dùng chung cho nhiều instance API nếu sau này scale), không lưu trong RAM của từng tiến trình Node. | Mở rộng tự nhiên giữa các microservice độc lập không dùng chung CSDL. |
| **Độ phù hợp với bài toán ĐHBK** | **Rất phù hợp:** hệ thống Modular Monolith ~200 người dùng đồng thời, yêu cầu phân quyền học thuật nghiêm ngặt, thu hồi vai trò và chuyển vai trò tức thì. | Thường phát huy lợi thế hơn ở kiến trúc nhiều microservice phân tán hoặc tích hợp bên thứ ba chuẩn OAuth2/OIDC. |

> **Gợi ý trả lời Hội đồng khi bị hỏi "Sao không dùng JWT?":**
> *"Hệ thống quản lý CTĐT có đặc thù phân quyền rất chặt: cán bộ có thể kiêm nhiệm nhiều vai trò và đổi vai trò liên tục trên Sidebar, đồng thời Phòng Đào tạo có thể thu hồi chức vụ hoặc khóa tài khoản bất cứ lúc nào. Với Session-based HttpOnly Cookie lưu tập trung trên PostgreSQL, mọi thay đổi trạng thái tài khoản hay vai trò có hiệu lực ngay lập tức, cookie được bảo vệ bởi HttpOnly + SameSite + CSRF header, và ứng dụng di động Flutter dùng chung được qua CookieJar mà không phải xây cơ chế refresh token phức tạp. Ngoài ra, với cổng tích hợp máy chủ dDUT tương lai (`/api/v1/*`), nhóm đã tách riêng xác thực không trạng thái bằng `X-Api-Key`."*

---

## 3. Cơ chế phân quyền hiện tại (RBAC lai 3 tầng + Active Role)

Hệ thống không chỉ dừng ở kiểm tra tên vai trò (Role-based đơn giản) mà triển khai **mô hình kiểm soát truy cập lai 3 tầng (Role → Permission → Resource Scope)** gắn với **Vai trò làm việc hiện hành (`activeRoleCode`)**, cài đặt tại `source/backend/src/shared/authz/`.

### 3.1. Ba tầng kiểm soát quyền

1. **Tầng 1 — Vai trò (Role: 6 vai trò R1–R6, kết hợp gán trực tiếp & suy diễn tự động):**
   - **Gán trực tiếp** trong bảng `RoleAssignment` (có hiệu lực theo đơn vị và hỗ trợ thu hồi/bổ nhiệm lại trong ngày nhờ partial unique index `WHERE "revokedAt" IS NULL`):
     - `R1`: Phòng Đào tạo và Bảo đảm chất lượng (phạm vi toàn trường).
     - `R2`: Ban lãnh đạo khoa (phạm vi theo `OrgUnit` Khoa được gán).
   - **Suy diễn tự động** trực tiếp từ bảng nghiệp vụ (đọc song song bằng `Promise.all` trong `ScopeService.loadDerivedAssignments()` — tối ưu phản hồi `/api/auth/me` còn ~78 ms):
     - `R3` (Giám đốc CTĐT): suy ra từ bảng `ProgramDirectorAssignment` còn hiệu lực.
     - `R4` (Điều phối nhóm chuyên môn): suy ra từ bảng `SubjectGroupMember` có vai trò điều phối.
     - `R5` (Giảng viên): suy ra từ bảng `SubjectGroupMember` hoặc bảng phân công giảng dạy `CourseLecturer`.
     - `R6` (Sinh viên): suy ra từ hồ sơ `Student` gắn với tài khoản.
   - Nhờ suy diễn tự động, khi một giảng viên được giao làm Giám đốc CTĐT mới hoặc thôi phụ trách học phần, quyền tự động khớp ngay với dữ liệu phân công mà không lo quên thu hồi quyền tay.

2. **Tầng 2 — Quyền thao tác (Permission Matrix + `@RequirePermission`):**
   - Mỗi vai trò gắn với một tập mã quyền chi tiết trong bảng `RolePermission` (ví dụ `course.view`, `course.create`, `syllabus.edit`, `changeRequest.approve`, `report.export`, `backup.view`). R1 có thể xem và cấu hình ma trận quyền tại trang **Quản trị → Ma trận quyền** (các ô cốt lõi được khóa bởi `locked-cells.ts` để tránh tự khóa quản trị).
   - Khi cán bộ kiêm nhiệm bật một vai trò qua `POST /api/auth/active-role`, hệ thống **chỉ nạp tập quyền thuộc đúng `activeRoleCode` đó** (không cộng gộp quyền của các vai trò cao hơn đang ẩn), đảm bảo khi tài khoản `demo` chuyển xuống `R5` sẽ nhìn thấy và thao tác đúng như một Giảng viên bình thường.

3. **Tầng 3 — Phạm vi tài nguyên (Resource Scoping tại `ScopeService` & tầng Service):**
   - Vượt qua `PermissionGuard` mới chỉ chứng minh người dùng có **quyền thực hiện hành động** (ví dụ có quyền `course.view` hoặc `program.view`).
   - Sau đó, từng Service nghiệp vụ đọc đối tượng `request.access` (chứa `activeRoleCode`, `facultyIds`, `directedProgramIds`, `coordinatedGroupIds`, `taughtCourseIds`, `studentId`) để **lọc chặt truy vấn Prisma (`WHERE`)** và **chặn truy cập chi tiết (403)** nếu đối tượng nằm ngoài phạm vi:
     - `R1`: xem toàn trường.
     - `R2`: chỉ xem ngành, CTĐT, học phần, nhóm chuyên môn và thống kê thuộc Khoa của mình.
     - `R3`: chỉ xem các CTĐT mình làm giám đốc và các học phần thuộc những CTĐT đó.
     - `R4`: chỉ xem học phần thuộc nhóm chuyên môn mình điều phối (và có quyền phân công giảng viên trực tiếp cho học phần trong nhóm).
     - `R5`: chỉ xem các học phần mình được phân công dạy chính/đồng giảng dạy (`CourseLecturer`) và các CTĐT chứa học phần đó.
     - `R6`: chỉ xem dữ liệu của chính `studentId` gắn với tài khoản qua `/api/portal/*` và `/api/students/:id/*`.
   - **Ngoại lệ ủy quyền (`@AllowDelegate`):** Tại hàng đợi duyệt và hành động phê duyệt, ngay cả khi người được ủy quyền không giữ trực tiếp chức vụ gốc ở vai trò đang bật, `PermissionGuard` kiểm tra thêm `ApprovalDelegation` còn hiệu lực trong ngày (`usableGrants`) để cho phép xử lý đúng các bước được ủy quyền.

### 3.2. Luồng thực thi chuẩn của một HTTP Request

```text
Client (Web React hoặc Mobile Flutter dDUT)
  │  Cookie: ctdt.sid=<signed-id>
  │  Header (nếu POST/PATCH/DELETE): x-requested-with: XMLHttpRequest
  ▼
[1] Caddy Reverse Proxy (HTTPS TLS 1.3 -> api:3000)
  ▼
[2] Express Session Middleware (connect-pg-simple -> tra bảng "Session" PostgreSQL)
  │   (Lưu ý: nếu đường dẫn bắt đầu bằng /api/v1/* thì bỏ qua bước này, dùng X-Api-Key)
  ▼
[3] Global Guard 1 — CsrfGuard
  │   Kiểm tra method an toàn (GET/HEAD/OPTIONS) hoặc header x-requested-with = XMLHttpRequest
  │   Nếu thiếu -> 403 CSRF_HEADER_MISSING
  ▼
[4] Global Guard 2 — AuthenticatedGuard
  │   Bỏ qua nếu route gắn @Public()
  │   Kiểm tra session.userId, quá hạn idle 60 phút, và User.status === ACTIVE trong DB
  │   Gắn request.user; cập nhật lastActivityAt (trừ route @PassiveRequest)
  │   Nếu không hợp lệ -> hủy session & trả 401 SESSION_REQUIRED
  ▼
[5] Global Guard 3 — PermissionGuard
  │   Gọi ScopeService.loadAccess(userId, session.activeRoleCode) -> gắn request.access
  │   Kiểm tra @RequirePermission(...) khớp quyền của activeRoleCode (hoặc @AllowDelegate / @AnyAuthenticated)
  │   Nếu không đủ quyền -> 403 PERMISSION_DENIED
  ▼
[6] ValidationPipe (whitelist + forbidNonWhitelisted + DTO transform)
  ▼
[7] Controller -> Domain Service -> Resource Scope Filtering (WHERE theo request.access) -> Prisma -> PostgreSQL
```

---

## 4. Tóm tắt các tệp nguồn liên quan

- Cấu hình ứng dụng & tách `/api/v1` dDUT: `source/backend/src/app.setup.ts`
- Chuỗi 3 Global Guard: `source/backend/src/app.module.ts`
- Kho lưu phiên PostgreSQL & thuộc tính cookie: `source/backend/src/shared/session/session-store.service.ts`
- Bảo vệ CSRF: `source/backend/src/shared/auth/csrf.guard.ts`
- Kiểm tra phiên & idle timeout: `source/backend/src/shared/auth/authenticated.guard.ts`
- Kiểm tra quyền & ủy quyền: `source/backend/src/shared/authz/permission.guard.ts`
- Tính phạm vi vai trò & Active Role: `source/backend/src/shared/authz/scope.service.ts`
- Đổi vai trò làm việc (`POST /api/auth/active-role`): `source/backend/src/features/auth/auth.controller.ts`
- Phía Mobile Flutter (Dio + CookieJar + CSRF): `dut-curiculum-app/lib/core/network/dio_module.dart`, `csrf_interceptor.dart`, `api_config.dart`
