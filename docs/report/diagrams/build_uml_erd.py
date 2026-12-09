"""Generate the seven report figures as standalone, editable SVGs."""
from pathlib import Path
import xml.etree.ElementTree as ET

OUTPUT = Path(__file__).resolve().parent / "svg"
NS = "http://www.w3.org/2000/svg"
SANS = "'Inter', 'Segoe UI', system-ui, sans-serif"
MONO = "'JetBrains Mono', 'Consolas', monospace"
INK, SLATE, LINE = "#172D43", "#475569", "#587084"
BLUE, TEAL, RED = "#1E40AF", "#11675F", "#A92E45"
WHITE, NAVY = "#FFFFFF", "#0F4C81"
PALE, MINT, ROSE = "#EFF5FF", "#EAF7F3", "#FFF1F3"


def element(parent, tag, **attrs):
    return ET.SubElement(parent, tag, {k.replace("_", "-"): str(v)
                                       for k, v in attrs.items() if v is not None})


def canvas(w, h, description):
    root = ET.Element("svg", xmlns=NS, width=str(w), height=str(h),
                      viewBox=f"0 0 {w} {h}", role="img")
    element(root, "title").text = description
    rect(root, 0, 0, w, h, WHITE, "none")
    return root


def rect(g, x, y, w, h, fill=WHITE, stroke=LINE, radius=0, **attrs):
    return element(g, "rect", x=x, y=y, width=w, height=h, rx=radius,
                   fill=fill, stroke=stroke, **attrs)


def label(g, x, y, value, size=15, weight=400, color=INK, anchor="middle", mono=False, **attrs):
    element(g, "text", x=x, y=y, font_family=MONO if mono else SANS, font_size=size,
            font_weight=weight, fill=color, text_anchor=anchor, **attrs).text = value


def circle(g, x, y, r, fill=WHITE, stroke=LINE, **attrs):
    element(g, "circle", cx=x, cy=y, r=r, fill=fill, stroke=stroke, **attrs)


def points(seq):
    return " ".join(f"{x:g},{y:g}" for x, y in seq)


def polygon(g, seq, fill, stroke="none"):
    element(g, "polygon", points=points(seq), fill=fill, stroke=stroke)


def line(g, seq, color=LINE, width=1.6, dash=None):
    element(g, "polyline", points=points(seq), fill="none", stroke=color,
            stroke_width=width, stroke_dasharray=dash, stroke_linejoin="round",
            stroke_linecap="round")


def direction(a, b):
    dx, dy = b[0]-a[0], b[1]-a[1]
    length = (dx*dx + dy*dy)**0.5
    return dx/length, dy/length


def arrow(g, seq, color=LINE, dashed=False):
    line(g, seq, color, dash="6 5" if dashed else None)
    a, b = seq[-2:]
    dx, dy = direction(a, b)
    x, y = b
    head = [(x-8*dx+4*dy, y-8*dy-4*dx), b, (x-8*dx-4*dy, y-8*dy+4*dx)]
    if dashed:
        line(g, head, color)
    else:
        polygon(g, head, color)


def obe():
    """High-level modules, access channels and shared foundations."""
    g = canvas(1240, 540, "Các phân hệ của hệ thống quản lý chương trình đào tạo")
    navy, teal, slate = "#0F4C81", "#0D9488", "#334155"
    border, surface = "#CBD5E1", "#F8FAFC"

    def text(parent, x, y, value, size=15, weight=400, color=slate):
        node = element(parent, "text", x=x, y=y, font_family="'Segoe UI', Arial, sans-serif",
                       font_size=size, font_weight=weight, fill=color, text_anchor="start")
        node.text = value

    def icon(parent, x, y, kind, color):
        # One consistent 24px line-icon system, used only at tier endpoints.
        glyph = element(parent, "g", transform=f"translate({x} {y})", fill="none",
                        stroke=color, stroke_width=1.6, stroke_linecap="round",
                        stroke_linejoin="round", aria_hidden="true", data_role="icon")
        paths = {
            "monitor": "M3 3H21V16H3Z M12 16V21 M7 21H17 M6 12H18",
            "phone": "M7 2H17Q19 2 19 4V20Q19 22 17 22H7Q5 22 5 20V4Q5 2 7 2Z M10 5H14 M11 19H13",
            "lock": "M7 10V7A5 5 0 0 1 17 7V10 M5 10H19V22H5Z M12 15V18",
            "sync": "M3 10A9 9 0 0 1 19 6L21 8 M21 3V8H16 M21 14A9 9 0 0 1 5 18L3 16 M3 21V16H8",
            "archive": "M3 3H21V8H3Z M5 8V21H19V8 M9 12H15 M9 16H15",
        }
        element(glyph, "path", d=paths[kind])

    # Access tier: two equal channels, each feeding the system boundary.
    for x, color, kind, name, audience in [
        (24, navy, "monitor", "Cổng quản lý Web", "(Cán bộ & Giảng viên · R1–R5)"),
        (632, teal, "phone", "Cổng sinh viên & App mô phỏng dDUT", "(R6)"),
    ]:
        channel = element(g, "g", data_role="access")
        rect(channel, x, 24, 584, 80, color, color, 8)
        icon(channel, x+22, 52, kind, WHITE)
        text(channel, x+64, 57, name, 19, 600, WHITE)
        text(channel, x+64, 83, audience, 14, 400, WHITE)
        arrow(g, [(x+292, 105), (x+292, 134)], color)

    # Core tier: a named boundary and six uniform domain modules.
    system = element(g, "g", data_role="system")
    rect(system, 24, 136, 1192, 276, surface, border, 8)
    text(system, 44, 165, "Hệ thống Quản lý Chương trình đào tạo", 18, 600, navy)
    line(system, [(44, 180), (1196, 180)], border, 1)
    modules = [
        ("Tổ chức & Phân quyền", "Đơn vị · Nhóm chuyên môn · 6 vai trò"),
        ("Học phần & ĐCCT 20 mục", "7 khối kiến thức · Phân công GV · Mẫu 2026"),
        ("CTĐT & Chuẩn đầu ra OBE", "Khung học kỳ · Chuyên ngành · Ma trận PLO–CLO"),
        ("Đề xuất & Phê duyệt 4 cấp", "Bản nháp riêng · Duyệt song song · Miễn Cấp 2"),
        ("Phiên bản & Báo cáo", "Lưu lịch sử · Gán khóa · Cây CTĐT · PDF/Excel"),
        ("Sinh viên & Xét tốt nghiệp", "Điều kiện đăng ký · Tiến độ tín chỉ · API dDUT"),
    ]
    for i, (name, detail) in enumerate(modules):
        x, y = 44 + (i % 3)*392, 192 + (i // 3)*108
        module = element(system, "g", data_role="module")
        rect(module, x, y, 368, 92, WHITE, border, 6)
        text(module, x+20, y+34, name, 17.5, 600, navy)
        text(module, x+20, y+63, detail, 13.5)

    # Shared foundations: short bidirectional links, without crossing labels.
    for x, kind, name in [
        (24, "lock", "Xác thực Session Cookie & RBAC"),
        (428, "sync", "Đồng bộ CSDL Trường & Tích hợp dDUT"),
        (832, "archive", "Sao lưu định kỳ & Nhật ký hệ thống"),
    ]:
        cx = x+192
        arrow(g, [(cx, 414), (cx, 442)], slate)
        polygon(g, [(cx-4, 422), (cx, 414), (cx+4, 422)], slate)
        foundation = element(g, "g", data_role="foundation")
        rect(foundation, x, 444, 384, 72, surface, border, 6)
        icon(foundation, x+16, 468, kind, slate)
        text(foundation, x+54, 485, name, 15, 600)
    return g


def cylinder(g, x, y):
    rect(g, x-24, y+6, 48, 32, "#E3F2EF", TEAL)
    element(g, "ellipse", cx=x, cy=y+38, rx=24, ry=6, fill="#E3F2EF", stroke=TEAL)
    rect(g, x-23, y+30, 46, 8, "#E3F2EF", "none")
    element(g, "ellipse", cx=x, cy=y+6, rx=24, ry=6, fill="#F6FBFA", stroke=TEAL)


def auth():
    g = canvas(1200, 390, "Xác thực phiên và phân quyền RBAC")
    stations = [57, 180, 338, 466, 617, 782, 946, 1115]
    _, proxy, session, _, _, _, controller, scope = stations
    for left, right in zip(stations, stations[1:]):
        arrow(g, [(left+36, 54), (right-35, 54)], NAVY)
    rect(g, 24, 34, 48, 36, PALE, NAVY, 3)
    line(g, [(24, 43), (72, 43)], NAVY)
    rect(g, 62, 48, 19, 30, WHITE, NAVY, 3)
    line(g, [(68, 72), (75, 72)], NAVY)
    circle(g, proxy, 49, 25, PALE, "#B8CDE0")
    rect(g, proxy-8, 35, 16, 23, WHITE, NAVY, 8)
    rect(g, proxy-14, 46, 28, 20, "#D2E4F4", NAVY, 3)
    circle(g, proxy, 55, 2, NAVY, NAVY)
    rect(g, session-24, 33, 48, 39, PALE, NAVY, 5)
    for y in (44, 53, 62):
        circle(g, session-14, y, 1.5, NAVY, NAVY)
        line(g, [(session-7, y), (session+13, y)], NAVY)
    for n, x in enumerate(stations[3:6], 1):
        polygon(g, [(x, 24), (x+24, 32), (x+21, 58), (x+15, 68),
                    (x, 78), (x-15, 68), (x-21, 58), (x-24, 32)], PALE, NAVY)
        label(g, x, 57, str(n), 16, 700, NAVY)
    rect(g, controller-26, 32, 52, 42, PALE, NAVY, 6)
    label(g, controller, 58, "{ }", 16, 700, NAVY, mono=True)
    polygon(g, [(scope-26, 32), (scope+26, 32), (scope+7, 53), (scope+7, 70),
                (scope-6, 76), (scope-6, 53)], MINT, TEAL)
    for x, name, detail in zip(stations,
            ["Clients", "Caddy Reverse Proxy", "express-session", "1. CsrfGuard",
             "2. AuthenticatedGuard", "3. PermissionGuard", "Controller / Service", "ScopeService"],
            ["Web · Mobile", "HTTPS / TLS", "Cookie ctdt.sid", "", "", "", "", "WHERE theo Active Role"]):
        label(g, x, 107, name, 15, 650)
        if detail:
            label(g, x, 132, detail, 13.5, color="#334155")
    for x, database in [(session, "PostgreSQL Session"), (scope, "PostgreSQL 18")]:
        arrow(g, [(x, 145), (x, 175)], TEAL)
        cylinder(g, x, 178)
        label(g, x, 246, database, 14, 600, TEAL)
    line(g, [(proxy, 145), (proxy, 285), (423, 285)], SLATE, dash="6 5")
    arrow(g, [(777, 285), (controller, 285), (controller, 121)], SLATE, True)
    rect(g, 423, 266, 354, 38, WHITE, "#A7B8C5", 19)
    label(g, 600, 290, "X-Api-Key  (/api/v1/* · dDUT Server)", 15, 600)
    for x, w, s in [(24, 326, "Tầng 1: Vai trò (Active Role)"),
                    (366, 436, "Tầng 2: Quyền thao tác (@RequirePermission)"),
                    (818, 358, "Tầng 3: Phạm vi dữ liệu (ScopeService)")]:
        rect(g, x, 326, w, 40, MINT, "#C3DCD5", 20)
        label(g, x+w/2, 351, s, 15, 600, TEAL)
    return g

def usecases():
    g = canvas(1320, 698, "Vai trò và ca sử dụng của hệ thống")
    rect(g, 252, 24, 816, 650, WHITE, "#506578", stroke_width=1.6)
    label(g, 660, 54, "Hệ thống Quản lý Chương trình đào tạo", 16, 700)
    groups = [
        (False, 224, "R1 · Phòng ĐT & BĐCL", NAVY, [
            (104, "Quản trị đơn vị, tài khoản", "& phân quyền"),
            (186, "Quản lý 7 khối kiến thức", "& danh mục"),
            (268, "Phê duyệt Cấp 4", "& Ban hành phiên bản"),
            (350, "Gán phiên bản theo khóa", "& Xét tốt nghiệp")]),
        (False, 440, "R2 · Ban Lãnh đạo Khoa", TEAL, [(440, "Phê duyệt Cấp 3 theo Khoa", "")]),
        (False, 584, "R3 · Giám đốc CTĐT", SLATE, [
            (542, "Thiết kế khung CTĐT", "& Ma trận PLO"), (630, "Phê duyệt Cấp 2 song song", "")]),
        (True, 165, "R4 · Điều phối NCM", TEAL, [
            (118, "Phân công giảng viên", "chính / phụ"), (215, "Phê duyệt Cấp 1 theo NCM", "")]),
        (True, 350, "R5 · Giảng viên", NAVY, [(350, "Soạn ĐCCT 20 mục", "& Đề xuất sửa đổi")]),
        (True, 561, "R6 · Sinh viên", SLATE, [
            (502, "Tra cứu khung CTĐT", "& ĐCCT theo khóa"),
            (620, "Kiểm tra điều kiện ĐK", "& Tiến độ tốt nghiệp")])
    ]
    for right, y, role, color, cases in groups:
        x, cx, side = (1222, 870, -1) if right else (113, 450, 1)
        for cy, first, second in cases:
            line(g, [(x+side*44, y), (cx-side*160, cy)], color, 1.4)
            element(g, "ellipse", cx=cx, cy=cy, rx=160, ry=31,
                    fill="#F8FBFD", stroke=color, stroke_width=1.35)
            label(g, cx, cy-3 if second else cy+5, first, 15, 550)
            if second:
                label(g, cx, cy+17, second, 15, 550)
        circle(g, x, y-27, 10, WHITE, color, stroke_width=2)
        line(g, [(x+side*20, y), (x+side*44, y)], color, 1.4)
        for path in [[(x, y-17), (x, y+15)], [(x-20, y), (x+20, y)],
                     [(x-14, y+36), (x, y+15), (x+14, y+36)]]:
            line(g, path, color, 2)
        label(g, x, y+60, role, 16, 650, color)
    return g


def sequence():
    g = canvas(1320, 952, "Trao đổi thông điệp trong quy trình duyệt đề xuất")
    xs = [117, 334, 551, 768, 985, 1202]
    for x, (a, b) in zip(xs, [
        ("Người đề xuất", "(R5 / R3)"), ("NestJS API", "(Điều phối)"),
        ("Cấp 1 (R4)", "Điều phối NCM"), ("Cấp 2 (R3)", "GĐ CTĐT (song song)"),
        ("Cấp 3 (R2)", "Ban LĐ Khoa"), ("Cấp 4 (R1)", "Phòng ĐT & BĐCL")]):
        rect(g, x-93, 24, 186, 57, PALE if x == xs[1] else "#F6F8FA", "#8298AD")
        label(g, x, 48, a, 16, 700)
        label(g, x, 69, b, 14, color=SLATE)
        line(g, [(x, 81), (x, 925)], "#93A4B3", 1, "5 5")

    def frame(x, end, y, bottom, kind, guard, red=False):
        c = RED if red else "#586B7C"
        rect(g, x, y, end-x, bottom-y, "none", c)
        polygon(g, [(x,y), (x+50,y), (x+50,y+15), (x+40,y+25), (x,y+25)],
                ROSE if red else "#EDF2F6", c)
        label(g, x+22, y+17, kind, 14, 700, c)
        caption(346 if x == 265 else 140, y+18, guard, "start", c)

    def caption(x, y, s, anchor="middle", c=INK):
        lines = s.split("\n")
        w = max(len(part) for part in lines)*8.5 + 8
        left = x-4 if anchor == "start" else x-w/2
        top = y-16-17*(len(lines)-1)
        rect(g, left, top, w, y+5-top, WHITE, "none", 3)
        for i, part in enumerate(reversed(lines)):
            label(g, x, y-17*i, part, 15, 500, c, anchor)

    # The lower return trace is a sibling operand, so a released proposal
    # cannot subsequently receive a return in the same interaction.
    frame(24, 1296, 183, 928, "alt", "[Đề xuất được phê duyệt]")
    line(g, [(24, 788), (1296, 788)], SLATE, 1.2, "7 5")
    caption(142, 806, "[Có quyết định hoàn trả]", "start")
    frame(265, 634, 213, 306, "opt", "[Nhánh Học phần / ĐCCT]")
    frame(265, 866, 311, 524, "alt", "[Khối bắt buộc duyệt Cấp 2]")
    line(g, [(265, 422), (866, 422)], SLATE, 1.2, "7 5")
    caption(346, 447, "[Khối GDĐC miễn duyệt Cấp 2]", "start")
    frame(40, 1280, 814, 920, "opt", "[Hoàn trả tại bất kỳ cấp nào]", True)
    for idx, top, bottom in [(0, 102, 126), (1, 116, 780), (2, 262, 295),
                             (3, 370, 405), (4, 560, 599), (5, 640, 680),
                             (0, 767, 786), (4, 843, 861), (1, 855, 905), (0, 898, 918)]:
        rect(g, xs[idx]-6, top, 12, bottom-top, "#E3EDFF", BLUE)

    def msg(a, b, y, s, dashed=False, c=NAVY, tx=None):
        sign = 1 if b > a else -1
        start, end = xs[a]+6*sign, xs[b]-6*sign
        arrow(g, [(start,y), (end,y)], c, dashed)
        caption(tx if tx is not None else (start+end)/2, y-8, s, c=RED if c == RED else INK)

    def selfcall(y, s):
        x = xs[1]+6
        arrow(g, [(x,y), (x+56,y), (x+56,y+18), (x+6,y+18)], NAVY)
        rect(g, x-5, y+18, 11, 11, "#D4E3FB", BLUE)
        caption(x+12, y-7, s, "start")

    msg(0, 1, 116, "1. Tạo và gửi đề xuất")
    selfcall(150, "2. Tạo working copy\n& xác định tuyến duyệt")
    msg(1, 2, 262, "3a. Giao duyệt Cấp 1")
    msg(2, 1, 295, "3b. Duyệt Cấp 1", True)
    msg(1, 3, 370, "4a. Giao song song\ncác GĐ CTĐT", tx=659)
    msg(3, 1, 405, "4b. Tất cả R3 đồng thuận", True, tx=659)
    selfcall(481, "4c. Bỏ qua Cấp 2")
    msg(1, 4, 560, "5a. Giao nhóm lãnh đạo Khoa")
    msg(4, 1, 599, "5b. Duyệt Cấp 3", True)
    msg(1, 5, 640, "6a. Chuyển duyệt cuối", tx=875)
    msg(5, 1, 680, "6b. Duyệt cuối + văn bản ký", True, tx=875)
    selfcall(721, "7. Transaction áp dụng\n& phát hành phiên bản")
    msg(1, 0, 771, "8. Thông báo hoàn tất", True)
    msg(4, 1, 855, "Hoàn trả kèm lý do", c=RED)
    msg(1, 0, 901, "Đưa về DRAFT\n& báo chỉnh sửa", True, RED)
    return g


def states():
    g = canvas(1240, 650, "Vòng đời phiên bản CTĐT và đề xuất thay đổi")
    for y, h, name in [(24, 210, "Phiên bản CTĐT — ProgramVersionStatus"),
                       (252, 374, "Đề xuất thay đổi — ChangeRequestStatus")]:
        rect(g, 24, y, 1192, h, WHITE, "#B3C2CF", 9)
        label(g, 47, y+31, name, 16, 700, anchor="start")

    def state(x, y, value, fill, w=150):
        rect(g, x-w/2, y-23, w, 46, fill, "#8295A7", 9)
        label(g, x, y+5, value, 15, 650)

    def final(x, y):
        circle(g, x, y, 11, WHITE, INK, stroke_width=1.8)
        circle(g, x, y, 7, INK, "none")

    for y, pending, accepted, last, approval, completion in [
        (105, "PENDING", "ACTIVE", "HISTORICAL", "Phê duyệt cuối", "Thay thế bản mới"),
        (351, "PENDING_L1..L4", "APPROVED", "EFFECTIVE", "Duyệt cuối", "Áp dụng")]:
        circle(g, 55, y, 8, INK, "none")
        state(160, y, "DRAFT", PALE)
        state(460, y, pending, "#FFF5DD")
        state(770, y, accepted, MINT)
        state(1080, y, last, MINT if last == "EFFECTIVE" else "#F0F3F6")
        final(1188, y)
        for start, end, event in [(63, 85, ""), (235, 385, "Gửi duyệt"),
                                  (535, 695, approval), (845, 1005, completion),
                                  (1155, 1177, "")]:
            arrow(g, [(start, y), (end, y)])
            if event:
                label(g, (start+end)/2, y-10, event)

    arrow(g, [(460,128), (460,164), (188,164), (188,128)], RED)
    label(g, 324, 154, "Hoàn trả", color=RED)
    arrow(g, [(770,128), (770,207), (132,207), (132,128)])
    label(g, 451, 197, "Nhân bản tạo nháp mới")

    arrow(g, [(425,374), (425,429), (188,429), (188,374)], RED)
    label(g, 307, 419, "Hoàn trả (RETURN)", color=RED)
    state(194, 515, "WITHDRAWN / REJECTED", ROSE, 246)
    arrow(g, [(132,374), (132,492)])
    label(g, 120, 444, "Rút đề xuất", anchor="end")
    arrow(g, [(490,374), (490,515), (317,515)])
    label(g, 404, 505, "Rút / Từ chối")
    arrow(g, [(194,538), (194,559)])
    final(194, 570)

    for i, status in enumerate(["PENDING_COORDINATOR", "PENDING_DIRECTOR",
                                "PENDING_FACULTY_LEADERSHIP", "PENDING_ACADEMIC_OFFICE"], 1):
        label(g, 645, 411+i*22, f"Cấp {i}", 13.5, 600, SLATE, "start")
        label(g, 701, 411+i*22, status, 13.5, color=SLATE, anchor="start", mono=True)
    label(g, 48, 607, "Nhánh CTĐT đi Cấp 3 → Cấp 4 (bỏ Cấp 1–2); khối GDĐC miễn Cấp 2",
          14, color=SLATE, anchor="start")
    return g

KEYS = {"PK": ("#FFF0C4", "#774900"), "FK": ("#E2EEFF", "#224E89"),
        "UK": ("#DDF3EC", "#145F52")}


def key(g, x, y, code):
    bg, fg = KEYS[code]
    rect(g, x, y, 29, 19, bg, "none", 5)
    label(g, x+14.5, y+14, code, 13, 700, fg, mono=True)


def table(g, x, y, name, fields, w=296, compact=False):
    h = 34 + 27*len(fields)
    rect(g, x, y, w, h, WHITE, "none")
    rect(g, x, y, w, 34, NAVY, "none")
    label(g, x+12, y+23, name, 16, 700, WHITE, "start")
    for i, (badge, field, typ) in enumerate(fields):
        row = y+34+i*27
        if i % 2 == 0:
            rect(g, x, row, w, 27, "#F2F6FA", "none")
        if badge:
            key(g, x+(6 if compact else 8), row+4, badge)
        field_offset = (40 if badge else 10) if compact else 45
        label(g, x+field_offset, row+18, field, 13 if compact else 14, anchor="start", mono=True)
        label(g, x+w-(7 if compact else 9), row+18, typ, 13, color=SLATE, anchor="end", mono=True)
    rect(g, x, y, w, h, "none", "#94A3B8")


def relation(g, seq):
    """Parent at first point, child at last. Markers follow the local tangent."""
    line(g, seq)
    (x, y), second = seq[:2]
    dx, dy = direction((x,y), second)
    x, y = x+8*dx, y+8*dy
    line(g, [(x-6*dy,y+6*dx), (x+6*dy,y-6*dx)])
    prev, (x, y) = seq[-2:]
    dx, dy = direction(prev, (x,y))
    line(g, [(x-7*dy,y+7*dx), (x-13*dx,y-13*dy), (x+7*dy,y-7*dx)])


def legend(g, y, x=778, text_size=None):
    rect(g, x, y, 558, 38, "#F8FAFC", "#CBD5DF", 6)
    for offset, badge, s in [(12,"PK","Khóa chính"), (139,"FK","Khóa ngoại"), (266,"UK","Duy nhất")]:
        key(g, x+offset, y+9, badge)
        label(g, x+offset+35, y+24, s, text_size or 13, anchor="start")
    relation(g, [(x+380,y+19), (x+426,y+19)])
    label(g, x+438, y+24, "Quan hệ 1:N", text_size or 14, anchor="start")


ID = ("PK", "id", "cuid")


def academic():
    g = canvas(1240, 872, "Quan hệ tổ chức, học phần, đề cương và chuẩn đầu ra")
    cols = [24, 324, 624, 924]
    w = 264
    org, course, version, syllabus = [x+w//2 for x in cols]
    right = cols[-1]+w

    def entity(x, y, name, fields):
        table(g, x, y, name, [ID, *fields], w, compact=True)

    def row(y, definitions):
        for x, (name, fields) in zip(cols, definitions):
            entity(x, y, name, fields)

    row(48, [
        ("OrgUnit", [("UK","unitCode","String"), ("FK","parentUnitId","String?")]),
        ("User", [("FK","orgUnitId","String?"), ("UK","userCode","String")]),
        ("RoleAssignment", [("FK","userId","String"), ("FK","roleId","String")]),
        ("SubjectGroup", [("FK","facultyId","String"), ("UK","groupCode","String")])])
    row(218, [
        ("KnowledgeBlock", [("UK","blockCode","String"), ("","requiresDirectorApproval","Bool")]),
        ("Course", [("FK","knowledgeBlockId","String?"), ("FK","ownerGroupId","String?")]),
        ("CourseLecturer", [("FK","courseId","String"), ("FK","lecturerId","String")]),
        ("Syllabus", [("FK","courseId","String"), ("","revisionNumber","Int?")])])
    entity(cols[3], 365, "CLO", [("FK","syllabusId","String"), ("","cloCode","String")])
    row(515, [
        ("Major", [("FK","facultyId","String?"), ("UK","majorCode","String")]),
        ("Program", [("FK","majorId","String?"), ("UK","programCode","String")]),
        ("ProgramVersion", [("FK","programId","String"), ("","status","enum")]),
        ("CurriculumItem", [("FK","versionId","String"), ("FK","courseId","String")])])
    entity(cols[1], 662, "PLO", [("FK","versionId","String"), ("","ploCode","String")])
    entity(cols[2], 662, "CoursePLOMapping", [("FK","curriculumItemId","String"),
        ("FK","ploId","String"), ("","contributionLevel","String?")])
    entity(cols[3], 662, "CLOPLOMapping", [("FK","curriculumItemId","String"),
        ("FK","ploId","String"), ("FK","cloId","String")])
    for y, gaps in [(108, (0,1)), (278, (0,1)), (575, (0,1,2)), (738, (1,2))]:
        for i in gaps:
            relation(g, [(cols[i]+w,y), (cols[i+1],y)])
    for route in [
            [(org,48),(org,24),(syllabus,24),(syllabus,48)],
            [(course,218),(course,189),(syllabus,189),(syllabus,218)],
            [(syllabus,333),(syllabus,365)],
            [(right,423),(right+20,423),(right+20,761),(right,761)],
            [(version,630),(version,645),(course,645),(course,662)],
            [(syllabus,630),(syllabus,645),(version+64,645),(version+64,662)]]:
        relation(g, route)
    legend(g, 810, x=650, text_size=13.5)
    return g


def workflow():
    g = canvas(1360, 674, "Quan hệ quy trình duyệt, khóa học, sinh viên và xét tốt nghiệp")
    for x, y, w, name, fields in [
        (24,40,296,"ChangeRequest",[("UK","requestCode","String"), ("","status","enum")]),
        (444,24,296,"ChangeItem",[("FK","changeRequestId","String"), ("","newValue","Json?")]),
        (444,163,296,"ApprovalStep",[("FK","changeRequestId","String"), ("","approvalLevel","Int")]),
        (782,40,200,"User",[("UK","userCode","String"), ("","status","enum")]),
        (1040,40,296,"ApprovalDelegation",[("FK","delegatorId","String"), ("FK","delegateId","String"),
                                              ("","validTo","DateTime")]),
        (24,310,296,"Cohort",[("UK","cohortCode","String"), ("","intakeYear","Int")]),
        (444,310,296,"CohortVersion",[("FK","cohortId","String"), ("FK","programVersionId","String")]),
        (1040,310,296,"ProgramEnrollment",[("FK","studentId","String"), ("FK","appliedVersionId","String")]),
        (24,477,296,"Student",[("FK","cohortId","String"), ("UK","studentCode","String")]),
        (444,477,296,"AcademicResult",[("FK","studentId","String"), ("","score4","Decimal?")]),
        (1040,477,296,"GraduationAudit",[("FK","enrollmentId","String"), ("","conclusion","enum")])]:
        table(g, x, y, name, [ID,*fields], w)
    for route in [
            [(320,94),(444,94)], [(320,131),(378,131),(378,240),(444,240)],
            [(982,114),(1040,114)], [(982,141),(1040,141)],
            [(320,390),(444,390)], [(171,425),(171,477)],
            [(320,551),(444,551)], [(284,477),(284,451),(882,451),(882,389),(1040,389)],
            [(1188,425),(1188,477)]]:
        relation(g, route)
    legend(g, 612)
    return g


FIGURES = {
    "01-obe-architecture": obe,
    "02-auth-rbac-flow": auth,
    "06-usecase-overview": usecases,
    "07-sequence-approval": sequence,
    "08-state-diagrams": states,
    "09a-erd-academic": academic,
    "09b-erd-workflow-student": workflow,
}


if __name__ == "__main__":
    OUTPUT.mkdir(exist_ok=True)
    for filename, build in FIGURES.items():
        root = build()
        ET.indent(root)
        path = OUTPUT / f"{filename}.svg"
        ET.ElementTree(root).write(path, encoding="utf-8", xml_declaration=True)
        print(path.name)
