"""Build seven report figures with the repository's deterministic SVG kit.

Run from any directory: python docs/report/diagrams/build_diagrams.py
Rasterize from the repository root with the command requested in the report.
Only this directory receives output; importing the shared kit creates no cache.

Layout: fixed landscape grids, explicit connector ports, shared junctions for
fan-in, and reference keys rather than crossing relationship lines in the ERD.
The requested state codes and entity identifiers are report-level notation.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from xml.etree import ElementTree as ET

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / ".agent/skills/architecture-diagram-drawer/scripts"))

from svg_kit import (  # noqa: E402
    FONT, Palette as P, build_sequence, card, db_cylinder, esc,
    group_box, h_bus, person_card, poly_arrow, state_box, svg_wrap, table_card,
)


def text(x, y, value, size=12, color=P.SUB, weight=400, anchor="start"):
    return (f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" '
            f'font-weight="{weight}" text-anchor="{anchor}" '
            f'fill="{color}">{esc(value)}</text>')


def line(points, color=P.LINE):
    """An unmarked shared bus segment, ending at an intentional junction."""
    d = "M " + " L ".join(f"{x} {y}" for x, y in points)
    return f'<path d="{d}" fill="none" stroke="{color}" stroke-width="1.4"/>'


def heading(number, title, sub):
    return [text(28, 34, f"{number:02d}  /  {title}", 22, P.INK, 700),
            text(28, 59, sub, 12)]


def finish(w, h, parts):
    return svg_wrap(w, h, "\n".join(parts))


def context():
    p = heading(1, "Sơ đồ ngữ cảnh hệ thống", "Quản lý chương trình đào tạo · Trường Đại học Bách khoa, ĐH Đà Nẵng")
    p += [group_box(436, 100, 414, 594, "HỆ THỐNG QUẢN LÝ CTĐT", fill=P.WHITE),
          card(466, 262, 354, 96, "Quản lý CTĐT ĐHBK", ["Web nội bộ · Cổng SV · dDUT mô phỏng"]),
          text(643, 410, "Đề xuất · Phê duyệt · Ban hành", 13, P.INK, 600, "middle"),
          text(643, 438, "PLO–CLO · Phiên bản · Tốt nghiệp", 12, anchor="middle")]
    actors = [
        ("Phòng ĐT & BĐCL", "R1 · Duyệt cuối", "Quản trị & duyệt"),
        ("Ban Lãnh đạo Khoa", "R2 · Duyệt cấp 3", "Duyệt theo khoa"),
        ("Giám đốc CTĐT", "R3 · Duyệt cấp 2", "Thiết kế CTĐT"),
        ("Điều phối NCM & GV", "R4–R5 · Đề xuất", "Soạn & đề xuất"),
        ("Sinh viên", "R6 · Chỉ đọc", "Tra cứu cá nhân"),
    ]
    for i, (title, sub, action) in enumerate(actors):
        y = 110 + i * 116
        p += [person_card(28, y, 242, 94, title, [sub]),
              poly_arrow([(270, y + 47), (436, y + 47)], action, 353, y + 47)]
    for y, title, sub, action, dashed in [
        (192, "CSDL Trường ĐHBK", "Nguồn dữ liệu đào tạo", "Đồng bộ", True),
        (348, "Máy chủ SMTP", "Thư thông báo", "Gửi thư", True),
        (504, "Hệ thống dDUT", "Ứng dụng của Trường", "REST API", False),
    ]:
        p += [card(1020, y, 232, 86, title, [sub], accent=P.GRAY),
              poly_arrow([(850, y + 43), (1020, y + 43)], action,
                         935, y + 43, dashed=dashed, color=P.GRAY)]
    p.append(text(28, 731, "Nét đứt: trao đổi nền · NCM: nhóm chuyên môn · BĐCL: bảo đảm chất lượng", 11))
    return finish(1280, 760, p)


def container():
    p = heading(2, "Sơ đồ kiến trúc thành phần", "Giao diện → Điều phối truy cập → Xử lý nghiệp vụ → Dữ liệu")
    p += [card(300, 100, 300, 72, "Trình duyệt Web", ["React 19 · AntD 6"], accent=P.DARK),
          card(740, 100, 300, 72, "Di động dDUT", ["Flutter · BLoC"], accent=P.DARK),
          group_box(28, 240, 1224, 278, "TẦNG XỬ LÝ", label_pos="bottom", fill=P.WHITE),
          card(60, 278, 230, 84, "Caddy · Cổng HTTPS", ["TLS 1.3"], accent=P.DARK),
          group_box(360, 264, 530, 218, "NestJS 12 · REST API", dashed=False, fill=P.WHITE),
          card(1000, 316, 220, 92, "Tác vụ nền", ["BullMQ · Thư · Đồng bộ · Xuất tệp"], accent=P.AMBER),
          group_box(28, 590, 1224, 160, "TẦNG DỮ LIỆU", label_pos="bottom", fill=P.WHITE),
          db_cylinder(80, 622, 250, 88, "PostgreSQL 18", ["CSDL chính · Lưu phiên"]),
          card(530, 622, 250, 88, "Lưu trữ tệp", ["Đề cương ký · Văn bản · Sao lưu"], accent=P.TEAL),
          card(972, 622, 250, 88, "Redis 8", ["Hàng đợi BullMQ"], accent=P.AMBER)]
    for i, label in enumerate(["Xác thực & quyền", "Quản lý CTĐT", "Danh mục học phần", "Đề cương chi tiết", "Luồng phê duyệt", "Xét tốt nghiệp"]):
        p.append(card(380 + (i % 3) * 172, 310 + (i // 3) * 88, 146, 56, label))
    p += [line([(450, 172), (450, 212)]),
          line([(890, 172), (890, 212), (175, 212)]),
          poly_arrow([(175, 212), (175, 278)], "HTTPS", 175, 235),
          poly_arrow([(290, 320), (360, 320)], "REST API", 325, 320),
          poly_arrow([(890, 362), (1000, 362)], "Điều phối", 945, 362, dashed=True, color=P.AMBER),
          poly_arrow([(420, 482), (420, 552), (205, 552), (205, 622)], "Đọc / ghi", 306, 552, color=P.TEAL),
          poly_arrow([(650, 482), (650, 622)], "Tệp đính kèm", 650, 566, color=P.TEAL),
          poly_arrow([(820, 482), (820, 534), (1040, 534), (1040, 622)], "Đưa vào hàng", 930, 534, color=P.AMBER),
          poly_arrow([(1140, 408), (1140, 622)], "Nhận việc", 1140, 572, dashed=True, color=P.AMBER),
          text(28, 779, "Tác vụ nền: email, đồng bộ, xuất PDF/Excel · Phiên đăng nhập lưu tại PostgreSQL", 11)]
    return finish(1280, 804, p)


def usecases():
    p = heading(3, "Phân rã chức năng & phạm vi vai trò", "Mỗi ô là một phân hệ · Mũi tên ngang nối vai trò với quyền trong phân hệ")
    roles = [("R1", "Phòng ĐT & BĐCL"), ("R2", "Ban Lãnh đạo Khoa"),
             ("R3", "Giám đốc CTĐT"), ("R4", "Điều phối NCM"),
             ("R5", "Giảng viên"), ("R6", "Sinh viên")]
    for i, (code, name) in enumerate(roles):
        p.append(card(28 + 220 * i, 82, 204, 56, code, [name], accent=P.DARK))
    systems = [
        ("Tổ chức & quyền", "Đơn vị · Tài khoản · Vai trò", ["Quản trị", None, None, None, None, None]),
        ("Học phần & ĐCCT", "Danh mục · Đề cương 20 mục", ["Quản lý", "Xem theo khoa", "Đề xuất CTĐT", "Đề xuất NCM", "Đề xuất học phần", "Tra cứu"]),
        ("CTĐT & đầu ra", "Thiết kế · PLO–CLO · Cây HP", ["Quản lý", "Xem theo khoa", "Thiết kế CTĐT", "Đề xuất CLO", "Đề xuất CLO", "Xem theo khóa"]),
        ("Đề xuất & duyệt", "Luồng phê duyệt 4 cấp", ["Duyệt cấp 4", "Duyệt cấp 3", "Duyệt cấp 2", "Duyệt cấp 1", "Tạo đề xuất", None]),
        ("Phiên bản & khóa", "Ban hành · Lịch sử · Gán khóa", ["Ban hành / gán khóa", "Xem / so sánh", "Xem / so sánh", "Xem / so sánh", "Xem / so sánh", "Xem theo khóa"]),
        ("Cổng sinh viên", "Xét tốt nghiệp · Web + di động dDUT", ["Xét theo lô", None, "Tra cứu CTĐT", None, None, "Tra cứu cá nhân"]),
    ]
    for i, (title, sub, scopes) in enumerate(systems):
        x, y = 28 + (i % 3) * 442, 166 + (i // 3) * 314
        p += [group_box(x, y, 420, 288, "", dashed=False, fill=P.WHITE),
              text(x + 18, y + 29, f"{i+1:02d}  {title}", 17, P.INK, 700),
              text(x + 18, y + 52, sub, 12)]
        for r, scope in enumerate(scopes):
            cy = y + 84 + r * 33
            p += [card(x + 18, cy - 11, 46, 24, f"R{r+1}", accent=P.DARK)]
            if scope:
                p += [poly_arrow([(x + 64, cy + 1), (x + 108, cy + 1)], color=P.BLUE),
                      text(x + 124, cy + 5, scope, 12, P.INK)]
            else:
                p.append(text(x + 124, cy + 5, "—", 12, P.GRAY))
    p.append(text(28, 820, "— Không thuộc phạm vi · Quyền ghi áp dụng theo phân công; thay đổi dữ liệu đã ban hành phải qua đề xuất.", 11))
    return finish(1360, 850, p)


def approval():
    participants = [("U", "GV / GĐ CTĐT", "Người đề xuất"),
                    ("A", "Hệ thống API", "Điều phối luồng duyệt"),
                    ("L1", "Cấp 1 (R4)", "Điều phối NCM"),
                    ("L2", "Cấp 2 (R3)", "Duyệt song song"),
                    ("L3", "Cấp 3 (R2)", "Một lãnh đạo khoa"),
                    ("L4", "Cấp 4 (R1)", "Phê duyệt cuối")]
    steps = [
        {"t": "msg", "from": "U", "to": "A", "text": "Tạo đề xuất"},
        {"t": "self", "at": "A", "text": "Bản sao làm việc"},
        {"t": "msg", "from": "U", "to": "A", "text": "Gửi duyệt"},
        {"t": "band_start", "label": "ALT [Nhánh Học phần / ĐCCT]"},
        {"t": "msg", "from": "L1", "to": "A", "text": "Duyệt cấp 1"},
        {"t": "band_end"},
        {"t": "band_start", "label": "ALT [Khối bắt buộc Cấp 2]"},
        {"t": "msg", "from": "L2", "to": "A", "text": "Duyệt song song"},
        {"t": "band_else", "label": "ELSE [Khối GDĐC bỏ qua Cấp 2]"},
        {"t": "msg", "from": "A", "to": "L3", "text": "Chuyển cấp 3"},
        {"t": "band_end"},
        {"t": "msg", "from": "L3", "to": "A", "text": "Duyệt cấp 3"},
        {"t": "msg", "from": "L4", "to": "A", "text": "Duyệt kèm văn bản"},
        {"t": "self", "at": "A", "text": "Áp dụng nguyên tử"},
        {"t": "self", "at": "A", "text": "Ban hành phiên bản"},
        {"t": "msg", "from": "A", "to": "U", "text": "Gửi thông báo", "dashed": True},
        {"t": "band_start", "label": "ALT [Hoàn trả tại cấp đang duyệt]", "border": P.RED, "bg": P.WHITE},
        {"t": "msg", "from": "A", "to": "U", "text": "Yêu cầu chỉnh sửa", "color": P.RED, "dashed": True},
        {"t": "band_end"},
    ]
    raw = build_sequence(participants, steps, width=1360)
    old_height = int(re.search(r'<svg[^>]*height="(\d+)"', raw).group(1))
    # Add a shared report heading without altering the kit or its lifeline grid.
    body = raw[raw.index("</defs>") + len("</defs>"):raw.rindex("</svg>")]
    defs = raw[raw.index("<defs>"):raw.index("</defs>") + len("</defs>")]
    p = heading(4, "Đề xuất – Phê duyệt đa cấp", "Nhánh CTĐT/PLO vào Cấp 3 · Hoàn trả ở cấp đang duyệt; gửi lại từ cấp đầu")
    p += [defs, f'<g transform="translate(0 68)">{body}</g>']
    return finish(1360, old_height + 68, p)


def state(x, y, w, title, code, color=P.BLUE):
    # Keep Vietnamese title and requested enum code on separate short lines.
    return (state_box(x, y, w, 72, "", accent=color) +
            text(x + w / 2, y + 29, title, 14, P.INK, 700, "middle") +
            text(x + w / 2, y + 52, f"[{code}]", 11, P.SUB, 400, "middle"))


def states():
    p = heading(5, "Máy trạng thái phiên bản & đề xuất", "Hai vòng đời nghiệp vụ trọng tâm trong cơ sở dữ liệu")
    p += [group_box(28, 96, 1224, 252, "VÒNG ĐỜI PHIÊN BẢN CTĐT", fill=P.WHITE),
          state(120, 164, 230, "Nháp", "DRAFT"),
          state(520, 164, 230, "Đang hiệu lực", "RELEASED", P.TEAL),
          state(920, 164, 230, "Lịch sử", "HISTORICAL", P.GRAY),
          poly_arrow([(350, 200), (520, 200)], "Ban hành", 435, 200),
          poly_arrow([(750, 200), (920, 200)], "Thay thế", 835, 200),
          poly_arrow([(635, 236), (635, 296), (235, 296), (235, 236)], "Nhân bản bản nháp", 435, 296, color=P.BLUE),
          group_box(28, 384, 1224, 322, "VÒNG ĐỜI ĐỀ XUẤT THAY ĐỔI", fill=P.WHITE),
          state(90, 454, 220, "Nháp", "DRAFT"),
          state(480, 454, 280, "Chờ duyệt", "PENDING L1→L4"),
          state(950, 454, 240, "Đã phê duyệt", "APPROVED", P.TEAL),
          state(480, 604, 280, "Yêu cầu chỉnh sửa", "RETURNED", P.RED),
          state(90, 604, 220, "Đã hủy", "CANCELLED", P.GRAY),
          poly_arrow([(310, 490), (480, 490)], "Gửi duyệt", 395, 490),
          poly_arrow([(760, 490), (950, 490)], "Duyệt cuối", 855, 490, color=P.TEAL),
          poly_arrow([(620, 526), (620, 604)], "Hoàn trả", 620, 564, color=P.RED),
          poly_arrow([(760, 640), (846, 640), (846, 564), (700, 564), (700, 526)], "Gửi lại", 846, 605, color=P.BLUE),
          poly_arrow([(200, 526), (200, 604)], "Hủy nháp", 200, 564, color=P.GRAY),
          poly_arrow([(520, 526), (520, 564), (350, 564), (350, 640), (310, 640)], "Rút đề xuất", 432, 564, color=P.GRAY),
          text(28, 741, "L1–L4: các cấp duyệt được áp dụng; cấp được miễn sẽ bỏ qua theo cấu hình.", 11)]
    return finish(1280, 770, p)


def erd():
    p = heading(6, "Thực thể – quan hệ cốt lõi", "5 cụm nghiệp vụ · Mã tham chiếu thay đường nối xuyên cụm")
    clusters = [
        ("Tổ chức & Tài khoản", [
            ("A1 · Đơn vị", "OrgUnit", "N:1 A1"),
            ("A2 · Tài khoản", "User", "N:1 A1"),
            ("A3 · Gán vai trò", "RoleAssignment", "N:1 A2,A1"),
            ("A4 · Nhóm chuyên môn", "SubjectGroup", "N:1 A1"),
        ]),
        ("Học phần & ĐCCT", [
            ("B1 · Khối kiến thức", "KnowledgeBlock", ""),
            ("B2 · Học phần", "Course", "N:1 B1,A4"),
            ("B3 · Phân công dạy", "CourseLecturer", "N:1 A2,B2"),
            ("B4 · Quan hệ HP", "CourseRelation", "N:1 B2×2"),
            ("B5 · Đề cương", "Syllabus", "N:1 B2"),
            ("B6 · Chuẩn CLO", "CLO", "N:1 B5"),
        ]),
        ("CTĐT & Chuẩn đầu ra", [
            ("C1 · Ngành đào tạo", "Major", "N:1 A1"),
            ("C2 · Chương trình", "Program", "N:1 C1"),
            ("C3 · Phiên bản", "ProgramVersion", "N:1 C2"),
            ("C4 · Định hướng", "ProgramTrack", "N:1 C3"),
            ("C5 · Dòng khung", "CurriculumItem", "N:1 C3,B2"),
            ("C6 · Chuẩn PLO", "PLO", "N:1 C3"),
            ("C7 · Ánh xạ CLO–PLO", "CLOPLOMapping", "N:1 B6,C6"),
        ]),
        ("Đề xuất & Phê duyệt", [
            ("D1 · Đề xuất", "ChangeRequest", "N:1 A2"),
            ("D2 · Bước duyệt", "ApprovalStep", "N:1 D1"),
            ("D3 · Mục thay đổi", "ChangeItem", "N:1 D1"),
            ("D4 · Ủy quyền", "ApprovalDelegation", "N:1 A2×2"),
            ("D5 · Gán khóa", "CohortVersion", "N:1 E1,C3"),
        ]),
        ("Sinh viên & Tốt nghiệp", [
            ("E1 · Khóa tuyển sinh", "Cohort", ""),
            ("E2 · Học kỳ", "Semester", ""),
            ("E3 · Sinh viên", "Student", "N:1 E1,A2"),
            ("E4 · Kết quả học", "AcademicResult", "N:1 E3,B2"),
            ("E5 · Xét tốt nghiệp", "GraduationAudit", "N:1 E3,C3"),
        ]),
    ]
    for col, (title, tables) in enumerate(clusters):
        x = 24 + col * 266
        p.append(group_box(x, 100, 248, 592, title, dashed=False, fill=P.WHITE))
        for row, (name, identifier, refs) in enumerate(tables):
            value = identifier + (f" · {refs}" if refs else "")
            fragment, height = table_card(x + 12, 146 + row * 76, 224, name, [value])
            assert height == 50
            p.append(fragment)
    p += [text(28, 717, "N:1 X = nhiều bản ghi tham chiếu một bản ghi X · ×2 = hai tham chiếu · Lược đồ khái niệm rút gọn", 11),
          group_box(24, 736, 1312, 88, "", dashed=False, fill=P.WHITE)]
    for i, (label, relation) in enumerate([
        ("Giảng viên – Học phần", "A2 1 — N B3 N — 1 B2"),
        ("Học phần – Khung", "B2 1 — N C5"),
        ("CLO – PLO", "B6 1 — N C7 N — 1 C6"),
        ("Đề xuất – Duyệt", "D1 1 — N D2"),
        ("Sinh viên – Kết quả", "E3 1 — N E4"),
    ]):
        x = 42 + 262 * i
        p += [text(x, 766, label, 12, P.INK, 700), text(x, 794, relation, 11)]
    return finish(1360, 850, p)


def deployment():
    p = heading(7, "Triển khai thực tế & CI/CD", "Từ mã nguồn đến máy chủ · Tự động kiểm tra, triển khai và phục hồi")
    p += [group_box(28, 92, 430, 660, "QUY TRÌNH CI/CD", fill=P.WHITE),
          card(65, 136, 356, 72, "Lập trình viên", ["Đẩy mã nguồn"], accent=P.DARK),
          card(65, 256, 356, 72, "GitHub", ["Nhánh main"], accent=P.DARK),
          group_box(65, 376, 356, 326, "GitHub Actions · CI/CD", dashed=False, fill=P.WHITE),
          card(90, 420, 306, 60, "Lọc thay đổi", ["Theo thư mục máy chủ / giao diện"]),
          card(90, 510, 306, 60, "Dựng & kiểm tra", ["Biên dịch · Kiểm mã · Kiểm thử"]),
          card(90, 612, 306, 60, "Triển khai SSH", ["Chuyển bản dựng đã kiểm tra"]),
          group_box(520, 92, 812, 660, "MÁY CHỦ ORACLE CLOUD · UBUNTU SERVER", fill=P.WHITE),
          card(625, 144, 600, 82, "Caddy · HTTPS", ["ctdt.oguri-lab.io.vn · Let's Encrypt"], accent=P.DARK),
          group_box(560, 294, 732, 270, "Docker Compose", label_pos="bottom", fill=P.WHITE),
          card(590, 322, 280, 72, "Giao diện Web", ["frontend"], accent=P.BLUE),
          card(950, 322, 300, 72, "API nghiệp vụ", ["backend-api"], accent=P.BLUE),
          db_cylinder(590, 452, 280, 74, "PostgreSQL 18", ["postgres-18"]),
          card(970, 452, 280, 74, "Redis 8", ["redis-8"], accent=P.AMBER),
          card(560, 612, 330, 72, "Giám sát dịch vụ", ["Kiểm tra sống · Tự hoàn tác"], accent=P.RED),
          card(934, 612, 320, 72, "Sao lưu định kỳ", ["pg_dump · PostgreSQL"], accent=P.TEAL),
          poly_arrow([(243, 208), (243, 256)], "Đẩy mã", 243, 232),
          poly_arrow([(243, 328), (243, 376)], "Kích hoạt", 243, 352),
          poly_arrow([(243, 480), (243, 510)]),
          poly_arrow([(243, 570), (243, 612)], "Đạt kiểm tra", 243, 591),
          poly_arrow([(396, 642), (490, 642), (490, 426), (560, 426)], "SSH", 490, 542, color=P.BLUE),
          h_bus(925, 226, 266, [730, 1100], 322, label="Định tuyến", bg=P.WHITE),
          poly_arrow([(870, 358), (950, 358)], "REST API", 910, 358),
          poly_arrow([(1010, 394), (1010, 426), (730, 426), (730, 452)], "Dữ liệu", 860, 426, color=P.TEAL),
          poly_arrow([(1140, 394), (1140, 452)], "Hàng đợi", 1140, 422, color=P.AMBER),
          poly_arrow([(610, 564), (610, 612)], color=P.RED),
          poly_arrow([(810, 526), (810, 586), (1094, 586), (1094, 612)], color=P.TEAL),
          text(560, 723, "Kiểm tra lỗi → tự hoàn tác · Sao lưu CSDL định kỳ", 11),
          text(28, 790, "Máy chủ và giao diện được kiểm tra theo phần mã thay đổi trước khi triển khai.", 11)]
    return finish(1360, 820, p)


BUILDERS = {
    "01-c4-context": context,
    "02-c4-container": container,
    "03-usecase-overview": usecases,
    "04-sequence-approval": approval,
    "05-state-machines": states,
    "06-erd-core": erd,
    "07-deployment-cicd": deployment,
}


def main():
    output = HERE / "svg"
    output.mkdir(parents=True, exist_ok=True)
    for name, builder in BUILDERS.items():
        svg = builder()
        root = ET.fromstring(svg)
        w, h = int(root.attrib["width"]), int(root.attrib["height"])
        assert 1100 <= w <= 1360 and 550 <= h <= 850, (name, w, h)
        # Catch diagonal connectors before rasterization. Rounded geometry in
        # person/database/state primitives is intentional, not a connector.
        for path in root.iter("{http://www.w3.org/2000/svg}path"):
            if "marker-end" not in path.attrib:
                continue
            numbers = list(map(float, re.findall(r"-?\d+(?:\.\d+)?", path.attrib["d"])))
            points = list(zip(numbers[::2], numbers[1::2]))
            assert all(x1 == x2 or y1 == y2 for (x1, y1), (x2, y2) in zip(points, points[1:]))
        target = output / f"{name}.svg"
        target.write_text(svg, encoding="utf-8")
        print(f"OK {target.name}: {w} x {h}; PNG 2x: {w * 2} x {h * 2}")


if __name__ == "__main__":
    main()
