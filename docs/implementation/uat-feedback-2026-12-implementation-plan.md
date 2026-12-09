# Kế hoạch triển khai: Cải tiến theo UAT Feedback Đợt 2 (04/12/2026) — Release `v1.1.0`

- **Nhánh:** `feat/uat-feedback-2026-12`
- **Ngày lập:** `09/12/2026`
- **Nguồn yêu cầu:** [FEEDBACK.md](../../FEEDBACK.md) (Đợt 2 ngày `04/12/2026`), [scrap-note.txt](../uat-feedback/scrap-note.txt), `Mau DCCT 2026_He thong quan ly CTDT.docx`, `DCCT Nhap mon CNS & UDTTNT_2026.docx`.

---

## 1. Phạm vi & Các gói thay đổi (`UAT2-01` .. `UAT2-17`)

### A. Database Schema & Migrations (1 migration duy nhất: `uat_feedback_2026_12`)
1. **Fix Bug #10 (`RoleAssignment`):** Xóa ràng buộc unique đầy đủ `RoleAssignment_userId_roleId_scopeUnitId_validFrom_key` và thay bằng **partial unique index** `WHERE "revokedAt" IS NULL` (kèm `COALESCE("scopeUnitId", '')`) để thu hồi quyền Lãnh đạo khoa / bất kỳ vai trò nào rồi bổ nhiệm lại trong cùng ngày không bị lỗi `P2002`.
2. **Đổi tên Cấp 4 (`UAT2-01`):** Cập nhật data `OrgUnit` (`unitCode = 'PDT'`) và `Role` (`roleCode = 'R1'`) từ `"Phòng Đào tạo"` → **`"Phòng Đào tạo và Bảo đảm chất lượng"`**.
3. **Phân công Giảng viên ↔ Học phần (`UAT2-03`):** Tạo bảng `CourseLecturer` (`id`, `courseId`, `lecturerId`, `isPrimary`, `assignedById`, `createdAt`, `updatedAt`; `@@unique([courseId, lecturerId])`, partial unique index tối đa 1 `isPrimary = true` mỗi `courseId`).
4. **Khối kiến thức động & Cấu hình bỏ qua Cấp 2 (`UAT2-05`, `UAT2-11`):**
   - `KnowledgeBlock`: thêm `requiresDirectorApproval Boolean @default(true)`, `sortOrder Int @default(0)`. Seed sẵn 7 khối chuẩn từ Mục 8 `Mau DCCT 2026` (cho R1 quản lý CRUD động).
   - `Course`: thêm `knowledgeBlockId String?` (FK `KnowledgeBlock`), `courseSymbol String?` (Mục 2 ĐCCT), `isCore Boolean @default(false)` (Học phần cốt lõi), `requiresDirectorApprovalOverride Boolean?` (`null` = theo Khối kiến thức, `true/false` = ngoại lệ riêng học phần).
   - `CurriculumItem`: thêm `isCore Boolean @default(false)`.
5. **Form duyệt cuối R1 & Upload văn bản ký duyệt (`UAT2-06`):**
   - Thêm enum `ChangeDocumentType.APPROVAL_DECISION` (văn bản đã được Hiệu trưởng ký duyệt do R1 tải lên ngay khi phê duyệt cuối).
   - `ChangeRequest.decisionNumber` và `ProgramVersion.decisionNumber` đã nullable trong DB; cập nhật DTO & service cho phép bỏ trống.
6. **Cấu trúc ĐCCT 20 mục chuẩn (`UAT2-16`):**
   - `Syllabus`: thêm `timeAllocation Json?` (6 dòng: Lý thuyết, Dự án PBL, Thực hành/Thí nghiệm, Thực tập, Đồ án, Tự học), `studentDuties String?` (Mục 13), `primaryReferences String?` (Mục 16.1), `academicEthics String?` (Mục 17), `otherContent String?` (Mục 20), `approvalSigners Json?` (Mục 19: Trưởng khoa, Giám đốc CTĐT, Giảng viên biên soạn).
   - `CLO`: thêm `knowledgeLevel String?`, `skillLevel String?`, `autonomyLevel String?`, `piIndicators String?` (Mục 11).
   - `CoursePLOMapping`: thêm `contributionLevel String?` (mức `I`, `T`, `U` hoặc tổ hợp `IT`, `TU`, `ITU` — Mục 12).
   - `AssessmentComponent`: thêm `assessmentItem String?` (Bài đánh giá), `rubricCriteria String?` (Tiêu chí Rubric), `itemWeight Decimal?` (Trọng số bài đánh giá % — Mục 14).
   - `WeeklyContent`: thêm `assessmentRefs String?` (Bài đánh giá A1.1, A1.2... — Mục 15).

### B. Backend Modules
1. **Auth & Active Role (`UAT2-04`):**
   - `session.activeRoleCode?: string` lưu vai trò đang làm việc.
   - `POST /api/auth/active-role` đổi vai trò đang chọn (kiểm tra user thực sự giữ vai trò đó).
   - `GET /api/auth/me` trả thêm `activeRoleCode` và `availableRoles: { roleCode, roleName }[]`.
   - `ScopeService.loadAccess(userId, activeRoleCode?)` lọc toàn bộ `assignments` & `permissions` theo đúng `activeRoleCode` khi được chọn → thực thi thật ở tầng BE!
2. **Course Lecturers & Role Scoping (`UAT2-03`):**
   - API `GET/POST/PATCH/DELETE /api/courses/:id/lecturers` — R4 (nhóm sở hữu học phần) và R1 thao tác trực tiếp không cần duyệt.
   - `CoursesService.list`: khi active role là R5 → chỉ trả các học phần giảng viên đó được phân công giảng dạy (chính hoặc phụ); khi active role là R4 → chỉ trả các học phần thuộc nhóm chuyên môn mình điều phối.
   - `SubjectGroupsService.list`: khi active role là R4 → chỉ trả nhóm mình điều phối.
   - `ProgramsService.list`: khi user không phải R1 (và có `orgUnitId` là Khoa) → chỉ trả CTĐT thuộc Khoa mình.
   - `ChangeRequestsService`: R5 được đề xuất ĐCCT cho mọi học phần mình tham gia giảng dạy (chính hoặc phụ).
3. **Knowledge Blocks & Director Approval Routing Settings (`UAT2-05`):**
   - Module `knowledge-blocks`: CRUD `KnowledgeBlock` cho R1 + API `GET/PATCH /api/knowledge-blocks/director-routing` (bật/tắt hàng loạt theo khối + ghi đè theo từng học phần).
   - `RoutingPlanner`: kiểm tra hiệu lực `course.requiresDirectorApprovalOverride ?? course.knowledgeBlock?.requiresDirectorApproval ?? true`. Nếu `false` → bỏ qua bước Cấp 2 (`APPROVAL_LEVEL.DIRECTOR`) với `skipReason = 'BLOCK_EXEMPT_DIRECTOR'`.
4. **Final Approval & Course History (`UAT2-06`, `UAT2-07`):**
   - `FinalApproveDto`: `decisionNumber` optional; hỗ trợ upload văn bản đã ký (`APPROVAL_DECISION`) trên đề xuất khi ở `PENDING_ACADEMIC_OFFICE`.
   - `GET /api/courses/:id/history`: trả danh sách các phiên bản đề cương (đánh dấu bản đang hiệu lực) + lịch sử các đề xuất điều chỉnh đã phê duyệt/hiệu lực của học phần.
5. **Track Credit Calculation Fix (`UAT2-11`):**
   - `ProgramTracksService.create`: gán `sortOrder = maxSort + 1` thay vì `0` để định hướng mới không chiếm vị trí `tracks[0]` làm sai lệch tiêu đề tín chỉ khung gốc.
   - `CurriculumReadService` & `ConsistencyChecker`: đảm bảo từng định hướng kiểm tra độc lập `commonCore + track` với tổng khai báo khung gốc (không cộng dồn các định hướng song song).
6. **Course–PLO Matrix & Syllabus 20-section API (`UAT2-09`, `UAT2-16`):**
   - `CoursePloMatrixService`: `weight` mặc định `1.00` khi tick checkbox (tương thích ngược DB), trả thêm `contributionLevel` (`I`/`T`/`U`) và `credits` của học phần.
   - `SyllabiService`, `ClosService`, `GradeFormulaService`, `WeeklyContentsService`: hỗ trợ đọc/ghi đầy đủ các trường chuẩn Mục 1–20 `Mau DCCT 2026`.
7. **Excel Statistics Export (`UAT2-14`):**
   - `GET /api/reports/courses-summary/export`: xuất `.xlsx` gồm mã HP, tên HP, số TC, khối kiến thức, học phần cốt lõi, nhóm CM, giảng viên chính, danh sách đồng giảng dạy, các CTĐT đang sử dụng.
8. **Real Data Cleanup & Seed (`UAT2-15`):**
   - Sửa `extract-people.ts` + `seed-people.ts` + thêm script đồng bộ sạch `source/backend/prisma/fix-real-data.ts`:
     - Đọc `DATA_GVien1/tmHosoGV.csv` & `tmProxDUT/tmHosoGV.csv` từ `D:/dut-mirror`.
     - Map đúng `orgUnitId` theo `MaBP` thật (chỉ giảng viên `MaBP = 102` thuộc Khoa CNTT, còn lại về đúng đơn vị của họ hoặc tạo đơn vị tương ứng).
     - Loại bỏ bản ghi rác (`10632`, `11714`) và vô hiệu hóa cán bộ nghỉ hưu (`HuuTri = 1`, `MaBP = 990`).
     - Xóa/thay các tài khoản tên giả bịa (`PGS.TS. Phạm Văn Điện`, `TS. Lê Hoàng Mạch`, `TS. Nguyễn Hữu Nhúng`...) bằng giảng viên thật trong `D:/dut-mirror`.
     - Seed `CourseLecturer` từ `DATA_GVien1/tmHocphanGV.csv` (851 dòng phân công thật CNTT; chọn 1 giảng viên đầu làm `isPrimary = true`).
     - Seed 7 `KnowledgeBlock` chuẩn từ Mục 8 `Mau DCCT 2026` và gán khối kiến thức mặc định cho các học phần.
     - Làm sạch mã khóa (`K25`, `K26`...) bị dính trong `ProgramVersion.programName`.

### C. Frontend Modules
1. **Auth & Role Switcher (`UAT2-04`):** Màn hình chọn vai trò ngay sau đăng nhập khi user có ≥ 2 role + dropdown **Chuyển vai trò** trên Header (refetch toàn bộ queries sau khi đổi role).
2. **Đổi tên Cấp 4 & Ẩn phân hệ ngoài phạm vi (`UAT2-01`, `UAT2-13`):** Đổi `"Phòng Đào tạo"` → `"Phòng Đào tạo và Bảo đảm chất lượng"` toàn hệ thống; ẩn Xét tốt nghiệp, Quản lý sinh viên và Cổng sinh viên khỏi sidebar chính (giữ routes/API nền).
3. **Cây CTĐT (`UAT2-12`):** `CourseGraphCanvas.tsx` — Tiên quyết = nét liền màu đỏ `#dc2626`, Học trước = nét liền màu xanh `#0284c7`, Song hành = nét đứt màu cam/tím + chú giải rõ màu.
4. **Ma trận Học phần – PLO (`UAT2-09`):** `CoursePloGrid.tsx` — checkbox tick thay ô nhập trọng số (ô trống hiện `-`), thêm cột `"Số tín chỉ"`, hỗ trợ mức đóng góp `I/T/U`.
5. **Form phê duyệt cuối & Hiển thị phiên bản (`UAT2-06`):** Nhãn `"Văn bản phê duyệt"` (không bắt buộc), `"Ngày phê duyệt"`, nút upload file văn bản Hiệu trưởng ký duyệt ngay trên `FinalApprovalPage`.
6. **Chi tiết Học phần (`UAT2-03`, `UAT2-05`, `UAT2-07`, `UAT2-11`):**
   - Chọn **Khối kiến thức** + toggle **Học phần cốt lõi** khi tạo/sửa Học phần.
   - Section **Giảng viên giảng dạy (chính/phụ)** trên chi tiết Học phần & chi tiết Nhóm chuyên môn cho R4 thao tác trực tiếp.
   - Tab **Lịch sử điều chỉnh** hiển thị lịch sử thay đổi & đánh dấu rõ bản đang có hiệu lực.
7. **Đề cương chi tiết 20 mục chuẩn (`UAT2-16`) & Thứ tự đề xuất (`UAT2-08`):**
   - Form & trang xem ĐCCT hiển thị đầy đủ 20 mục chuẩn `Mau DCCT 2026` (tự động điền Mục 1–8 từ Học phần/Giảng viên/Quan hệ, cho nhập Mục 9–20, mặc định 3 câu Đạo đức khoa học).
   - Sắp xếp lại thứ tự loại đề xuất theo luồng ĐCCT.
8. **Quản trị Khối kiến thức & Setting duyệt Cấp 2 (`UAT2-05`):** Trang quản trị cho R1 quản lý danh mục Khối kiến thức động và cấu hình bỏ qua Cấp 2 theo khối + ngoại lệ từng học phần.
9. **Gán CTĐT cho khóa mới & Chọn khóa bằng Checkbox (`UAT2-10`):** Bộ lọc đơn 1 năm (single-select) trên `BulkAssignCohortProgramsModal`; chuyển chọn nhiều khóa trên `CohortVersionAssignmentForm` sang checkbox.
10. **Xuất Excel thống kê học phần (`UAT2-14`):** Nút xuất báo cáo thống kê học phần (CTĐT + giảng viên) trên trang Báo cáo.

### D. Tài liệu, Kiểm thử & Phát hành (`UAT2-17`)
- Cập nhật `docs/requirement/REQUIREMENTS.md`, `docs/design/erd.md`, `docs/design/data-dictionary.md`, `docs/progress/todo.md`.
- Viết mới **Hướng dẫn sử dụng** (`docs/user-guide.md`).
- Viết mới **Báo cáo tổng hợp thay đổi qua các giai đoạn (Đợt 1 & Đợt 2)** (`docs/releases/evolution-summary.md`) kèm sơ đồ SVG/PNG (dùng `architecture-diagram-drawer`) và ảnh chụp màn hình thật (Playwright) minh họa rõ từng cải tiến.
- Cập nhật `CHANGELOG.md`, chạy typecheck + lint + unit tests + build sạch, tạo PR → merge `main` → tạo tag `v1.1.0` & publish GitHub Release.
