# Project TODO

Legend: ✅ Done | 🔄 In Progress | ⚠️ Stub/Partial | ❌ Not Started | ⏸️ Deferred (hoãn)

ENTRY FORMAT: `| XX | Item description | ❌ | Short approach note — what the implementation should do |`

**MVP (2026-10-18):** F-01..F-08, F-10, F-11, F-13, F-14, F-15 làm trước (`docs/planning/epics.md` §0); các tính năng khác ghi `sau MVP`.

Một dòng cho mỗi tính năng; việc chi tiết (CV-xxx) ở `docs/planning/task-breakdown.md`, câu hỏi ở `docs/planning/feature-questions.md`, kế hoạch ở `docs/implementation/`.

---

## UAT Đợt 2 (04/12/2026) & Phát hành v1.1.0 (09/12/2026)

| Item | Status | Notes |
|---|---|---|
| UAT2-01..UAT2-17 (Toàn bộ 17 hạng mục phản hồi Đợt 2) | ✅ | Hoàn tất ngày `09/12/2026`: Đổi tên `Phòng Đào tạo và Bảo đảm chất lượng`, Active Role (BE session + FE picker/switcher), 7 Khối kiến thức động + Bypass Cấp 2 GĐ CTĐT (`/knowledge-blocks`), `CourseLecturer` N–N chính/phụ, ĐCCT 20 mục chuẩn ĐHBK 2026, Ma trận PLO dạng Checkbox + Số TC, Cây CTĐT 3 màu/nét, Upload văn bản Hiệu trưởng ký duyệt (`APPROVAL_DECISION`), Lịch sử điều chỉnh trên trang Học phần, Xuất Excel thống kê HP, sửa Bug #10 thu hồi/bổ nhiệm lại & Bug lệch tín chỉ Track, ẩn nhóm Sinh viên/Xét tốt nghiệp khỏi sidebar. |
| Làm sạch dữ liệu thật `ctdt_real` từ `D:\dut-mirror` | ✅ | Chạy `source/backend/prisma/fix-real-data.ts`: 233 GV về đúng 27 Đơn vị, vô hiệu hóa 76 dòng rác/nghỉ hưu, 22 GV thật Khoa CNTT, 915 phân công GV trên 373 HP, 459/459 HP phân loại 7 Khối kiến thức (70 HP cốt lõi), làm sạch 102 tên CTĐT khỏi mã khóa. |
| Tài liệu bàn giao & Release `v1.1.0` | ✅ | [Hướng dẫn sử dụng](../user-guide.md), [Báo cáo tổng hợp tiến trình cải tiến](../releases/evolution-summary.md) kèm 3 sơ đồ & 9 ảnh chụp màn hình thật, `CHANGELOG.md`, `FEEDBACK.md`, Tag & GitHub Release `v1.1.0`. |

---

## Rà soát production — 30/11/2026

| Item | Status | Notes |
|---|---|---|
| Báo cáo luồng và phản hồi UI | ✅ local | [Báo cáo nghiệp vụ cho người vận hành](../reviews/2026-11-30/bao-cao-luong-nghiep-vu.html), đã viết lại với 9 sơ đồ phân nhánh, ví dụ 3→4 TC và phạm vi/thời điểm tác động. Tái hiện status=ALL 400 và HK7-1 trên production chỉ đọc; sửa URL, menu thao tác ngành, sidebar, bố cục lọc, bảng CTĐT và dung sai cảnh báo cùng kỳ. FE 126 test, BE 518 test; build/typecheck qua; chưa deploy. Lượt viết lại báo cáo chạy lại 110 test/7 file liên quan, không cộng dồn lượt trùng. |
| Xác minh dữ liệu HK7-1 và nghiệp vụ ghi | ❌ | Đối chiếu ngưỡng 6 TC / danh sách 3 TC với nguồn; kiểm trên bản sao dữ liệu các luồng duyệt, gán khóa, chuyển CTĐT, nhập điểm, xét tốt nghiệp/queue, GPA biên và phân quyền R1–R6. Không coi GET production thành nghiệm thu end-to-end. |
| Chốt tác động học phần và hiệu lực | ❌ | Danh mục cập nhật ngay sau duyệt; loại môn/tương đương còn dùng chung; ngoại lệ kỳ đã bắt đầu có thể tự chọn trên UI; đính chính có thể chuyển khóa đang học; cập nhật đề cương nhiều CTĐT có thể bỏ qua CTĐT lỗi. Đã giải thích trong báo cáo, chưa sửa các cơ chế này. |

## F-28 — Demo mobile (phần backend)

| # | Item | Status | Notes |
|---|---|---|---|
| F-28 | Tài khoản sinh viên tổng hợp cho demo mobile | ✅ | Backend `prisma/demo-student.ts` + `pnpm db:demo-student`, docs phạm vi/vận hành; tsc/oxlint/Prettier qua. App ở repo riêng `dut_curriculum_app`; chưa chạy script hoặc kiểm tra API trên CSDL. [Báo cáo](../implement-report/f-28-demo-student-account-implement-report.md) |
| F28-MANUAL | Chạy tài khoản demo và xác minh portal/eligibility/graduation | ❌ | Người dùng chạy `pnpm db:demo-student` hai lần khi PostgreSQL hoạt động; kiểm tra số lượng ổn định, đăng nhập và dữ liệu. Chạy lại sau rebuild/restore; không coi là đã deploy |

## Core / Infrastructure

| #    | Item                                          | Status | Notes                                                                                                                                                                                                                           |
| ---- | --------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-00 | Khung backend + frontend, trạng thái hệ thống | ✅     | `GET /api/health`, `HealthPage`; kiểm thử đơn vị và đầu-cuối                                                                                                                                                                    |
| C-01 | Thiết lập Claude Code + tài liệu dự án        | ✅     | `.claude/`, `CLAUDE.md`, `docs/architecture`, `docs/progress`                                                                                                                                                                   |
| C-02 | Câu hỏi theo tính năng                        | ✅     | Trả lời 2026-10-18; câu trống nhận A; bốn trả lời khác A đã sửa vào tài liệu nguồn                                                                                                                                              |
| C-04 | Kế hoạch triển khai tính năng | ✅ | F-09/F-12/F-16/F-17/F-18 đã build theo kế hoạch; F-18 BE/FE/docs hoàn tất 2026-10-30; F-19..F-25 đã merge (PR #26–#31); F-26/F-27 có mã hoàn tất 2026-10-31; BE e2e chạy lại 677/677 trên PostgreSQL/Redis của compose |
| C-03 | Sửa lỗi mẫu `claude-code-templates`           | ❌     | Bốn lỗi; sửa ở mẫu và bản đang dùng cùng lúc; cần đồng ý                                                                                                                                                                        |

## Kiểm tra chức năng MVP, F-09, F-12, F-16 và F-17

| Hạng mục                                                          | Trạng thái | Ghi chú                                                                                                                                                                                                                                             |
| ----------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tài liệu ca kiểm thử và kiểm tra chức năng tự động theo tính năng | ✅ | 17 tính năng đã có mã; đếm trực tiếp 874 ca = 479 tự động Passed + 395 Manual chưa chạy (MVP 759/381/378 + F-09 30/27/3 + F-16 27/22/5 + F-12 26/21/5 + F-17 32/28/4). Không đồng nghĩa nghiệm thu đầy đủ — `docs/testing/test-cases/README.md` |
| Ba lỗi ứng dụng từ suite (F11-TC_063, F11-TC_026, F15-TC_001)     | ✅         | Đã sửa 2026-10-22, ghi `docs/troubleshooting/error_log.md`; ba test bỏ `test.fixme`, Passed                                                                                                                                                         |
| F-06 — quyết định US-021 AC3                                      | ✅         | Người dùng chốt 2026-10-25: sửa tiêu chí, giữ ma trận; sửa học phần trong G được, PATCH chương trình B không phân công trả 403 — `docs/progress/handoff.md` §3.2                                                                                    |
| F-14 — quyết định bản làm việc                                    | ✅         | Người dùng chốt 2026-10-25: xóa khi Từ chối/Thu hồi bằng `WorkingCopyService.discard`; diff vẫn đọc từ `ChangeItem` — báo cáo F-14, phần quyết định bổ sung                                                                                         |
| Chuỗi `mvp-flow.spec.ts`                                          | ✅         | Caller chạy ngày 2026-10-25: lần 3 và 4 đều 14 Passed (9 setup + 5 ca MVP), 1.7 phút/lần; ghi Passed cho MVP-TC_001..005. Đã kiểm đường ban hành đầu tiên thành `ACTIVE` và bản từ duyệt ba cấp là `PENDING`; không bao gồm kích hoạt bản tương lai |
| Kích hoạt bản 1.1 vào học kỳ tương lai                            | ❌         | Chưa bao phủ `PENDING → ACTIVE` qua `release-activation.processor.ts`; cần đúng ngày bắt đầu học kỳ với worker thật đang chạy, rồi kiểm đổi bản đang áp dụng                                                                                        |
| Flake `chooseOption` trong MVP và F-09                            | ⚠️         | `fixtures/select.ts:22`: trước qua curriculum.ts:27; ngày 10/26/26 cũng gặp F09-TC_001 qua spec F-09:22 (Loại dữ liệu vẫn aria-expanded=true, value rỗng sau 10 giây). Failed 1/2 lượt F-09, chưa sửa; Passed không chứng minh hết flake            |
| 395 ca thủ công | ❌ | MVP 378 + F-09 3 + F-16 5 (023..027) + F-12 5 (022..026) + F-17 4 (029..032); không được thay bằng tự động. Đầu vào Khoa C1..C10 và lịch/fixture nghiệm thu vẫn còn — `docs/testing/test-cases/README.md` |

## DUT legacy seed

| Hạng mục                                 | Trạng thái | Ghi chú                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extractor + loader dữ liệu CTĐT DUT      | ✅         | Hoàn tất 2026-10-23; caller kiểm chứng migrate + base/demo/DUT seed trên PostgreSQL dùng một lần: 24 programs, 46 versions, 3.295 items, 3.135 requisites; lần hai created 0; `vitest run prisma` 52 passed; JSON deterministic và sensitive-pattern grep sạch — `docs/implement-report/dut-legacy-seed-implement-report.md` §V-01 |
| Xác nhận `LoaiDK`                        | ❌         | Default 0 → `PRIOR`, 1 → `PREREQUISITE`, 2 → `COREQUISITE`; chờ Phòng Đào tạo                                                                                                                                                                                                                                                      |
| Xác nhận degree level K2026              | ❌         | Default `BACHELOR`, riêng frame `1024046` → `ENGINEER`; chờ Khoa                                                                                                                                                                                                                                                                   |
| Xác nhận course-type mapping             | ❌         | Default: `LoaiHP = 1` → `CONDITIONAL`, `LoaiHP = 3` → `LAB`, `DATN = 1` → `CAPSTONE`; không có giờ lý thuyết thì `ThucTap > 0` → `INTERNSHIP`, tiếp đến `DoAn > 0` → `PROJECT`; còn lại `THEORY`                                                                                                                                   |
| Xác nhận synthetic program codes         | ❌         | Default `CNTT-*` theo program map; chờ mã chính thức của Khoa                                                                                                                                                                                                                                                                      |
| Xác nhận chính sách ngày semester legacy | ❌         | Default không ghi đè ngày hiện hữu; conflict `2025-2026-1` đã giữ `2025-09-08` thay vì legacy `2025-08-04`                                                                                                                                                                                                                         |
| Chuyển nguồn seed DUT sang bản sao `tmProxDUT` | ❌ | Mới hơn dump `DHBK_CDS`; xem [báo cáo khám phá](../reference/dut-school-db-discovery.md) |
| Mở rộng ánh xạ học kỳ cho hậu tố `11` và `30` | ❌ | `semesterFromLegacyCode` hiện từ chối |
| Phân tích ghi chú tự chọn thành nhóm | ❌ | Từ `tmKhungCT.Note` + `Hocky` + `tmKhungTC`; liên quan DEBT-05 (C10) |

## B1 — Nền tảng và danh mục học phần

| #    | Item                               | Status | Notes                                                                                                                                                                                  |
| ---- | ---------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-01 | Đăng nhập, phiên                   | ✅     | Dựng 2026-10-18; kiểm thử xanh, seed đã chạy, người dùng đi thử 6 bước bằng trình duyệt đạt                                                                                            |
| F-02 | Tài khoản, vai trò, phạm vi quyền  | 🔄     | Mã xong; Playwright 22/22 Passed. Migration và seed đã chạy; còn ca thủ công. — `docs/implement-report/f-02-accounts-roles-permissions-implement-report.md`                            |
| F-03 | Đơn vị và nhóm chuyên môn          | 🔄     | Mã xong; Playwright 20/20 Passed. Còn migration `subject_groups` trên máy người dùng và ca thủ công. — `docs/implement-report/f-03-org-units-subject-groups-implement-report.md`       |
| F-04 | Danh mục học phần                  | 🔄     | Mã xong; Playwright 58/58 Passed. Còn migration `courses` trên máy người dùng và ca thủ công. — `docs/implement-report/f-04-course-catalog-implement-report.md`                        |
| F-05 | Quan hệ học phần, nhóm tương đương | 🔄     | Mã xong; Playwright 26/26 Passed. Còn migration `course_relations` trên máy người dùng và ca thủ công. — `docs/implement-report/f-05-course-relations-equivalence-implement-report.md` |

## B2 — Chương trình đào tạo và khung

| #    | Item                                  | Status | Notes                                                                                                                                                                                                                                                                      |
| ---- | ------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-06 | Thông tin chương trình, Giám đốc CTĐT | 🔄     | Mã xong; Playwright 21/21 Passed. Còn migration `programs` + seed, thay dữ liệu 1024034, quyết định US-021 AC3 và ca thủ công. — `docs/implement-report/f-06-programs-directors-implement-report.md`                                                                       |
| F-07 | Khung chương trình, nhóm tự chọn      | 🔄     | Mã xong; Playwright 26/26 Passed. Còn migration `curriculum` + seed, dữ liệu Excel/DEMO* và ca thủ công. — `docs/implement-report/f-07-curriculum-elective-groups-implement-report.md`                                                                                     |
| F-08 | Kiểm tra nhất quán                    | 🔄     | Mã xong; Playwright 13/13 Passed. Còn migration `credit_mismatch_acceptance` trên máy người dùng và ca thủ công. — `docs/implement-report/f-08-consistency-check-implement-report.md`                                                                                      |
| F-09 | Nhập, xuất Excel                      | ✅     | Xong BE + FE + browser walk 2026-10-26; 27 ca tự động Passed, 3 Manual chưa chạy; TC_001 Failed 1/2 lượt do flake chooseOption chưa sửa. Mẫu mặc định nhãn SRS 4.3; còn nợ file Excel thật của Khoa — `docs/implement-report/f-09-excel-import-export-implement-report.md` |

## B3 — Đề cương và chuẩn đầu ra

| #    | Item                         | Status | Notes                                                                                                                                                                                                                                                                                              |
| ---- | ---------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-10 | Đề cương                     | 🔄     | Mã xong; Playwright 37/37 Passed. Còn migration `syllabi`, `FILES_ROOT` bền vững và ca thủ công. — `docs/implement-report/f-10-syllabus-implement-report.md`                                                                                                                                       |
| F-11 | PLO, CLO, ma trận            | 🔄     | Mã xong; Playwright 49/49 Passed (F11-TC_063/F11-TC_026 sửa 2026-10-22); còn migration `outcomes` và ca thủ công. — `docs/implement-report/f-11-plo-clo-matrices-implement-report.md`                                                                                                              |
| F-12 | Công thức điểm, đánh giá–CLO | ✅     | Hoàn tất BE-01..BE-08, FE-01..FE-06 ngày 2026-10-27; còn Manual F12-TC_022..026 và đầu vào Khoa C1 (đơn vị/ngưỡng). — [Kế hoạch](../implementation/f-12-grade-formula-assessment-clo-implementation-plan.md); [Báo cáo](../implement-report/f-12-grade-formula-assessment-clo-implement-report.md) |

## B4 — Đề xuất thay đổi và phiên bản

| #    | Item                         | Status | Notes                                                                                                                                                                                                                                |
| ---- | ---------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-13 | Đề xuất thay đổi             | 🔄     | Mã xong; Playwright 28/28 Passed. Còn migration `change_requests` + seed trên máy người dùng và ca thủ công. — `docs/implement-report/f-13-change-requests-implement-report.md`                                                      |
| F-14 | Duyệt ba cấp, thông báo      | 🔄     | Mã xong; Playwright 31/31 Passed. Migration đã áp trên `ctdt-dev-pg`; còn quyết định xóa/giữ bản làm việc và ca thủ công. — `docs/implement-report/f-14-three-level-approval-notifications-implement-report.md`                      |
| F-15 | Ban hành, ảnh chụp phiên bản | 🔄     | Mã xong; Playwright 33/33 Passed (F15-TC_001 sửa 2026-10-22); migration đã áp trên `ctdt-dev-pg`; còn seed học kỳ/khóa và ca thủ công. — `docs/implement-report/f-15-release-version-snapshots-implement-report.md`                  |
| F-16 | So sánh phiên bản, gán khóa  | ✅     | Hoàn tất BE-01..BE-07, FE-01..FE-06 và DOC-01 ngày 2026-10-27 — [Kế hoạch](../implementation/f-16-version-compare-cohort-assignment-implementation-plan.md); 22 Automated Passed, 5 Manual TC_023..027 + C9 còn nợ; F-12/F-17 đã hoàn tất, chờ chọn feature tiếp theo |
| F-26 | Sao lưu, diễn tập phục hồi   | ✅     | Mã xong BE-01..07 + CLI `pnpm backup:drill` + trang `/operations/backups`; spec restore-drill/verifier/files có. Diễn tập cục bộ 2026-10-31 với pg_dump 18.6: RESTORED 7/7, nghiệm thu SUCCEEDED, sửa 2 lỗi (bộ thiếu `files/`, mã lỗi nghiệm thu). Nợ vận hành: 7 đêm sao lưu, diễn tập B5/B6, sao chép ngoài máy, dữ liệu có bản ban hành; `ctdt_real` máy này thiếu 1 tệp `ChangeRequestDocument` — [Sổ tay](../technical/backup-restore-runbook.md), [Kế hoạch](../implementation/f-26-backup-restore-drill-implementation-plan.md) |

## B5 — Sinh viên, điều kiện đăng ký, xét tốt nghiệp

| #    | Item                             | Status | Notes                                                                                                                                                                        |
| ---- | -------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-17 | Hồ sơ sinh viên, kết quả học tập | ✅ | BE-01..BE-10, FE-01..FE-06 và docs hoàn tất 2026-10-29; 28 Automated Passed + 4 Manual Not run. Playwright 14/14 gồm auth setup; còn matrix gaps BE-10, NFR-05/ngân sách test 100 giây, cấu hình khóa cục bộ và full suites chưa chạy lại — [Kế hoạch](../implementation/f-17-student-records-results-import-implementation-plan.md); [Báo cáo](../implement-report/f-17-student-records-results-import-implement-report.md) |
| F-18 | Điều kiện đăng ký học phần       | ✅     | [Kế hoạch](../implementation/f-18-course-registration-eligibility-implementation-plan.md); được người dùng chấp nhận với mặc định 2026-10-26; BE/FE/docs hoàn tất 2026-10-30 — [báo cáo](../implement-report/f-18-course-registration-eligibility-implement-report.md); còn Manual TC_015/016, C3 |
| F-19 | Xét tốt nghiệp                   | ✅     | Xét hàng loạt trong worker — [Kế hoạch](../implementation/f-19-graduation-review-implementation-plan.md); BE+FE có mã 2026-10-30: BE unit 363/363, BE e2e graduation 19/19 + batches 8/8 + corrections 10/10 + permission-table 185/185, FE 85/85; docs + test case F19 (35 = 19 Passed + 16 Manual) đồng bộ 2026-10-30; còn 16 ca Manual, đầu vào Khoa C4 — [Báo cáo](../implement-report/f-19-graduation-review-implement-report.md) |
| UI-01 | Điều hướng không gian làm việc CTĐT (`ProgramWorkspaceLayout`, `useUrlQuery`, `navigationMemory`) | ✅ | PR #35, 2026-10-31 |
| UI-02 | Dọn quan hệ học phần và `ProgramsUsingList` | ✅ | PR #37, 2026-10-31 |
| UI-03 | Rà soát nghiệp vụ và UI CTĐT / học phần / phê duyệt theo vai trò R5→R4→R3→R1 | 🔄 | Đang làm; test để sau cùng |
| DEV-01 | `pnpm dev:setup` dựng hạ tầng Docker một lệnh | ✅ | PR #34, 2026-10-31 |
| TAIGA-01 | Lập lại backlog Taiga: 13 sprint 15/06–15/12/2026 | ✅ | PR #36, 2026-10-31 |
| SMOKE-01 | Smoke checklist 29 kịch bản theo vai (`docs/testing/smoke-checklist.md`) thay cho 413 ca thủ công | ✅ | PR #43; chưa chạy vòng 1 |
| DEBT-01 | Chạy smoke vòng 1, duyệt luồng R5→R4→R3→R1 trên UI, chụp màn hình cho impeccable polish (Playwright đã chạy 2026-11-01; ghi chú "thiếu `source/e2e/.env`" là sai, tệp đã có) | ❌ | |
| DEBT-02 | Thêm `REDIS_DB=0` vào `source/backend/.env.example` | ❌ | Người dùng làm (sửa của trợ lý bị từ chối quyền) |
| DEBT-03 | `ctdt_real` bị từ chối sao lưu `BACKUP_FILE_MISSING`: 1 `ChangeRequestDocument` trỏ tới tệp mất | ❌ | Khôi phục tệp hoặc xóa tài liệu trước khi bật sao lưu |
| DEBT-04 | Số quyết định giữ chỗ `DUT-<programCode>-<version>`: đã bỏ giữ chỗ (2026-10-31), số quyết định để NULL, chờ số thật của Khoa (xem DEBT-08) | ✅ | Đóng bằng reseed; số thật nợ Khoa |
| DEBT-05 | 213 dòng tự chọn chưa thuộc nhóm: đã dựng nhóm theo quy tắc SRS, còn 0 dòng không nhóm (2026-10-31) | ✅ | Đóng bằng reseed (C10 phần nhóm) |
| DEBT-08 | Câu hỏi mở cho Khoa sau reseed: trạng thái GRADUATED/WITHDRAWN không suy ra được, văn bằng khóa K2026, số quyết định ban hành thật, 37 khung lệch tín chỉ, ý nghĩa `LoaiDK` | ❌ | Nợ Khoa |
| DEBT-06 | Vận hành: 7 đêm sao lưu, diễn tập B5/B6, sao chép ngoài máy, fixture 300 học phần/500 sinh viên + k6 canonical, uptime dài hạn, NFR-02 trên phần cứng thật, bản 1.1 PENDING→ACTIVE ngày đầu học kỳ | ❌ | |
| DEBT-07 | Flake `chooseOption` chưa sửa; Taiga MCP không kết nối được trong phiên 2026-10-31 | ❌ | |
| F-20 | Cổng sinh viên                   | ✅     | Cổng sinh viên đã merge (PR #26–#31) vào main; còn Manual và đầu vào Khoa C4 (cập nhật 2026-10-31) |
| F-21 | API cho dDUT                     | ✅     | API dDUT đã merge (PR #26–#31) vào main; còn đầu vào Khoa C6 (cập nhật 2026-10-31) |

## B6 — Tích hợp, báo cáo, hoàn thiện

| #    | Item                                       | Status | Notes                                                                                                                                                                                    |
| ---- | ------------------------------------------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-22 | Đồng bộ cơ sở dữ liệu Trường               | ✅     | Đồng bộ DB Trường đã merge (PR #26–#31) vào main; còn đầu vào Khoa C5 (cập nhật 2026-10-31) |
| F-23 | Báo cáo kiểm định | ✅ | [Kế hoạch](../implementation/f-23-accreditation-reports-implementation-plan.md); đã merge PR #29 (2026-10-31 xác nhận trong `git log`), còn ca thủ công |
| F-24 | Đồ thị, PDF, dòng thời gian, bảng sức khỏe | ✅     | Đã merge (PR #26–#31) vào main; còn đầu vào Khoa C7 (cập nhật 2026-10-31) |
| F-25 | Ủy quyền, email, nhắc hạn                  | ✅     | Đã merge (PR #26–#31) vào main; còn đầu vào Khoa C8 (cập nhật 2026-10-31) |
| F-27 | Triển khai, thử tải, theo dõi hoạt động    | ✅     | Xong: Node 24, Dockerfile BE/FE, `deploy/compose.yaml` + Caddyfile, bộ thu health, logger JSON tự viết (không pino, không Uptime Kuma — người dùng chốt 2026-10-31), kịch bản k6 chỉ-đọc + preflight với đường dẫn sinh viên đã xác minh. Nợ: fixture tổng hợp 300 học phần/500 sinh viên, chạy k6 canonical trên stack thật, bằng chứng uptime dài hạn — [Triển khai](../operations/deployment.md), [Kế hoạch](../implementation/f-27-deployment-load-test-monitoring-implementation-plan.md) |
| DEBT-09 | F12-TC_004 flaky: sau khi lưu ánh xạ đánh giá–CLO, ô đã tick đôi khi hiện bỏ chọn và "Chưa được đánh giá" còn nguyên; chạy riêng thì đạt. Nghi remount với dữ liệu đề cương cũ trong `AssessmentCloTab`/`useEditorRemountKey`, chưa chứng minh | ❌ | |
| DEBT-10 | F09-TC_001 flaky một lần trong lượt chạy dài (hết hạn tải xuống/"Tải tệp mẫu"); đạt hai lần khi chạy riêng | ❌ | |
| DEBT-11 | a11y AntD: sau trạng thái loading của mutation, nút "Tiếp tục xác nhận" trong `CohortVersionAssignmentForm` giữ biểu tượng loading ẩn nên tên truy cập đọc "loading Tiếp tục xác nhận"; hiển thị bình thường | ❌ | |
| DEBT-12 | Demo Oracle Free: apply, DNS (Route 53), deploy tự động, CI và secrets đã xong 2026-11-01; chạy tại https://ctdt.oguri-lab.io.vn ([demo-oracle-free](../operations/demo-oracle-free.md)) | ✅ | PR #52; repo nay ở `PBL6-cur-management` |
| DEBT-13 | Demo: đổi mật khẩu admin và tạo tài khoản demo theo vai trò trước khi gửi link cho giảng viên | ❌ | Qua màn Quản trị; không ghi mật khẩu vào repo |
| DEBT-14 | Demo: chuyển từ VM x86 tạm (`trial.tf`, tín dụng tới ~2026-12-01) sang A1 Always Free khi hết "Out of host capacity" | ❌ | Đặt `trial_x86_vm=false`, UPSERT Route 53, chạy lại `set-ci-secrets.sh`; `apply-until-capacity.sh` đang săn |
| DEBT-15 | Demo: chưa kiểm tra đăng nhập bằng Playwright trên link công khai | ❌ | |
| DEBT-16 | Bỏ chức năng thêm chương trình trên UI (DEC-12, U-2 đổi 2026-11-06): nút, tuyến `/programs/new`, nhánh tạo của `ProgramFormPage` | ✅ | FE 31/31, tsc, oxlint sạch; Playwright f-06/f-07/f-08/f-11/mvp-flow chưa chạy lại (Docker tắt) |
| DEBT-17 | Đóng `POST /api/programs` ở backend (hiện R1 vẫn tạo được bằng gọi API trực tiếp) | ❌ | Chờ quyết định; e2e backend và fixture Playwright đang tạo chương trình qua endpoint này, phải đổi cách dựng dữ liệu trước |
| DEBT-18 | Danh sách lỗi của thành viên nhóm mục 2–6: bản Nháp hiện "Đang sử dụng"/phiên bản mặc định; khung chưa có chế độ sửa thật; modal dòng khung thiếu Điểm học/Điểm chuyển/Khối kiến thức; ban hành cần kiểm tra điều kiện + phê duyệt; góp ý thầy Hồng Hải | ❌ | Đã phân loại 2026-11-06, chưa bắt đầu |
| DEBT-19 | Chạy lại BE e2e (change-requests, routing, permission-table) và Playwright cho [workflow-fixes](../implementation/workflow-fixes-implementation-plan.md) khi Docker lên; các ca cũ có thể còn kỳ vọng bỏ qua NO_COORDINATOR/NO_DIRECTOR và việc từ chối R4/R5 tạo đề xuất | ❌ | Mã xong 2026-11-07, unit xanh |
| DEBT-20 | Phương án C: lan thay đổi học phần (tên, tín chỉ, tiên quyết) sang phiên bản chương trình mới, như ban hành đề cương | ❌ | Hiện chỉ có cảnh báo ảnh chụp (phương án B) |
| DEBT-21 | Đề xuất bị trả lại sau phê duyệt cuối gửi lại được nhưng không bỏ được | ❌ | Ưu tiên thấp |
| DEBT-22 | Sinh lại `source/frontend/src/shared/api/schema.d.ts` bằng `pnpm api:types` khi backend chạy | ❌ | `requestType` trên `FinalApprovalPreviewDto` đang thêm tay; 2026-11-07 sửa tay thêm cho danh sách chương trình (`facultyId`/`releaseYear`/`intakeYear`, `majorCode`, `majorName`, `releasedVersions`, `ProgramReleasedVersionDto`) |
| DEBT-24 | Chạy BE e2e cho `GET /api/programs` (lọc `facultyId`/`releaseYear`/`intakeYear`, `releasedVersions`) và Playwright f-06 cho [danh sách tổng quan](../implementation/program-list-overview-implementation-plan.md) khi Docker lên; spec f-06 có thể còn kiểm cột "Phiên bản hiện hành" đã bỏ | ❌ | Mã xong 2026-11-07; unit BE 1898/1898, FE 719/719 (executor báo) |
| DEBT-25 | Đầu vào Khoa: TT 74/2026 cho phép mã ngành thứ hai nhưng hệ thống chỉ lưu một `majorCode` | ❌ | Chờ Khoa; cần migration nếu phải lưu |
| DEBT-26 | `/impeccable polish` + `audit` cho danh sách chương trình (MH-21) cùng đợt chụp màn hình | ❌ | |
| DEBT-23 | Ghi chú khảo sát luồng: mục "lan thay đổi chọn phiên bản mới nhất" đã bác bỏ; nhóm tương đương toàn trường cần R1 duyệt trực tiếp là theo thiết kế | ✅ | Chỉ ghi nhận, không có việc |
