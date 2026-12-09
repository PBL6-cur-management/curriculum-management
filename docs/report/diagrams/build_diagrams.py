"""Generate eleven report SVGs using the repository's deterministic SVG kit.

Run from any directory: python docs/report/diagrams/build_diagrams.py
Explicit ports, 16 px lanes, opaque labels, orthogonal paths, and landscape pages.
The academic ERD has twelve grid cells; related tables share a cell as needed.
Identifiers and counts follow the supplied report specification.
Only this script and SVGs in the adjacent svg/ directory are written.
"""

from __future__ import annotations

import re
import sys
from itertools import combinations
from pathlib import Path
from xml.etree import ElementTree as ET

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / ".agent/skills/architecture-diagram-drawer/scripts"))

from svg_kit import (  # noqa: E402
    FONT, Palette as P, card, esc, group_box, person_card,
    poly_arrow, state_box, svg_wrap, table_card,
)

MIN_LANE = 16
NS = "{http://www.w3.org/2000/svg}"


def text(x, y, value, size=12, color=P.SUB, weight=400, anchor="start"):
    return (f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" '
            f'font-weight="{weight}" text-anchor="{anchor}" fill="{color}">'
            f'{esc(value)}</text>')


def inside_segment(a, b, rect):
    """Test open node interiors; a segment may terminate at a boundary port."""
    x, y, w, h = rect
    if a[0] == b[0]:
        return x < a[0] < x + w and max(min(a[1], b[1]), y) < min(max(a[1], b[1]), y + h)
    return y < a[1] < y + h and max(min(a[0], b[0]), x) < min(max(a[0], b[0]), x + w)


class Figure:
    def __init__(self, number, title, subtitle, width=1360, height=800):
        assert 1200 <= width <= 1360 and 620 <= height <= 860
        self.w, self.h = width, height
        self.parts = [text(28, 36, f"{number}  /  {title}", 22, P.INK, 700),
                      text(28, 62, subtitle, 12)]
        self.nodes, self.routes, self.labels = [], [], []

    def group(self, x, y, w, h, label, bottom=False, **kwargs):
        self.parts.append(group_box(x, y, w, h, label, label_pos="bottom" if bottom else "top", **kwargs))

    def node(self, x, y, w, h, title, lines=(), accent=P.BLUE, person=False, state=False):
        if person:
            fragment = person_card(x, y, w, h, title, lines)
        elif state:
            fragment = state_box(x, y, w, h, title, accent=accent)
        else:
            fragment = card(x, y, w, h, title, lines, accent=accent)
        self._node(x, y, w, h, title, fragment)

    def _node(self, x, y, w, h, title, fragment):
        assert x >= 20 and y >= 80 and x + w <= self.w - 20 and y + h <= self.h - 20
        self.nodes.append((title, (x, y, w, h)))
        self.parts.append(f'<g data-node="{esc(title)}" data-box="{x},{y},{w},{h}">{fragment}</g>')

    def table(self, x, y, w, name, fields):
        fragment, h = table_card(x, y, w, name, fields)
        self._node(x, y, w, h, name, fragment)
        return h

    def label(self, x, y, label, color=P.SUB, size=11):
        lines = label.split("\n")
        bw = max(map(len, lines)) * 6.4 + 16
        bh = len(lines) * 15 + 7
        assert x - bw / 2 >= 10 and x + bw / 2 <= self.w - 10, label
        self.labels.append((label, (x-bw/2, y-bh/2, bw, bh)))
        self.parts.append(f'<g data-label="{esc(label)}"><rect x="{x-bw/2}" y="{y-bh/2}" '
                          f'width="{bw}" height="{bh}" rx="4" fill="#FFFFFF"/>')
        for i, ln in enumerate(lines):
            self.parts.append(text(x, y + 4 + (i - (len(lines)-1)/2)*15, ln, size, color, anchor="middle"))
        self.parts.append("</g>")

    def arrow(self, points, label=None, at=None, color=P.LINE, dashed=False):
        assert len(points) >= 2
        for a, b in zip(points, points[1:]):
            assert a != b and (a[0] == b[0] or a[1] == b[1]), (a, b)
        self.routes.append(points)
        self.parts.append(poly_arrow(points, color=color, dashed=dashed))
        if label:
            assert at is not None, "Place every label explicitly."
            self.label(*at, label, color=color)

    def bus(self, points, color=P.LINE, dashed=False):
        """Draw a shared stem once; branches meet it at explicit junctions."""
        self.arrow(points, color=color, dashed=dashed)
        self.parts[-1] = re.sub(r' marker-end="[^"]+"', '', self.parts[-1])

    def note(self, x, y, value, **kwargs):
        self.parts.append(text(x, y, value, **kwargs))

    def validate(self):
        def overlap(a,b):
            return min(a[0]+a[2],b[0]+b[2]) > max(a[0],b[0]) and min(a[1]+a[3],b[1]+b[3]) > max(a[1],b[1])
        for (a,ar),(b,br) in combinations(self.nodes,2):
            assert not overlap(ar,br), f"Overlapping nodes: {a}, {b}"
        for label,lr in self.labels:
            for title,nr in self.nodes:
                assert not overlap(lr,nr), f"Label covers node: {label}, {title}"
        segments = []
        for route_id, pts in enumerate(self.routes):
            for a, b in zip(pts, pts[1:]):
                assert 20 <= min(a[0], b[0]) <= max(a[0], b[0]) <= self.w - 20
                assert 80 <= min(a[1], b[1]) <= max(a[1], b[1]) <= self.h - 20
                for title, rect in self.nodes:
                    assert not inside_segment(a, b, rect), f"Connector enters {title}: {a} -> {b}"
                segments.append((route_id, a, b))
        for (i, a, b), (j, c, d) in combinations(segments, 2):
            ah, ch = a[1] == b[1], c[1] == d[1]
            if ah == ch:
                axis, off = (0, 1) if ah else (1, 0)
                overlap = min(max(a[axis], b[axis]), max(c[axis], d[axis])) - max(min(a[axis], b[axis]), min(c[axis], d[axis]))
                if overlap > 0:
                    distance = abs(a[off] - c[off])
                    assert distance >= MIN_LANE, f"Overlapping/close lanes ({distance} px): {a,b,c,d}"
            else:
                h1, h2, v1, v2 = (a, b, c, d) if ah else (c, d, a, b)
                px, py = v1[0], h1[1]
                if min(h1[0], h2[0]) <= px <= max(h1[0], h2[0]) and min(v1[1], v2[1]) <= py <= max(v1[1], v2[1]):
                    assert (px, py) in (h1, h2, v1, v2), f"Crossing: {a,b,c,d}"
        return len(self.routes)

    def svg(self):
        self.validate()
        self.parts.append(text(28, self.h-16, "PBL6 · Khoa CNTT · Trường Đại học Bách khoa, ĐH Đà Nẵng", 10, P.GRAY))
        return svg_wrap(self.w, self.h, "\n".join(self.parts)).replace('<svg xmlns=', '<svg role="img" xmlns=', 1)


def obe():
    f = Figure("01", "Mô hình cấu trúc CTĐT và truy vết chuẩn đầu ra OBE",
               "Ngành → CTĐT → Khung học phần → Đề cương chi tiết → Chuẩn đầu ra", height=740)
    xs, w = [28, 292, 556, 820, 1084], 248
    titles = ["Ngành & CTĐT", "7 Khối kiến thức", "Học phần & Quan hệ", "ĐCCT 20 mục (2026)", "Chuẩn đầu ra & Đánh giá"]
    for x, title in zip(xs, titles):
        f.group(x, 100, w, 576, title, dashed=False, fill=P.WHITE)
    for i in range(4):
        f.arrow([(xs[i]+w, 180), (xs[i+1], 180)])
    f.node(44, 218, 216, 64, "Major", ["Ngành đào tạo"])
    f.node(44, 318, 216, 64, "Program", ["Chương trình đào tạo"])
    f.node(44, 418, 216, 76, "ProgramVersion", ["Khung theo phiên bản"])
    f.node(44, 542, 216, 76, "ProgramTrack", ["Định hướng chuyên ngành"])
    for y1, y2 in [(282,318), (382,418), (494,542)]:
        f.arrow([(152,y1),(152,y2)])
    blocks = ["GDĐC (miễn Cấp 2)", "Cơ sở ngành", "Chuyên ngành", "Tự chọn", "Thực tập", "Đồ án TN", "Khối khác"]
    for i, title in enumerate(blocks):
        f.node(308, 218+i*58, 216, 42, title, accent=P.TEAL)
    f.node(572, 218, 216, 70, "Course", ["Mã HP · Số tín chỉ"])
    f.node(572, 328, 216, 70, "CourseLecturer", ["Phân công giảng dạy"])
    f.arrow([(680,288),(680,328)], "1:N", (705,308))
    f.node(572, 458, 216, 140, "Quan hệ học phần", ["Tiên quyết", "Học trước", "Song hành"])
    for y, title, detail in [(218,"Thông tin chung (1–8)","Thông tin học phần"),
                             (326,"Nội dung & CLO (9–13)","Chuẩn đầu ra học phần"),
                             (434,"Đánh giá & Kế hoạch (14–15)","Tổ chức dạy và học"),
                             (542,"Học liệu & Phê duyệt (16–20)","Tài liệu và xác nhận")]:
        f.node(836,y,216,92,title,[detail])
    f.node(1100,218,208,70,"CLO (Bloom)",["Chuẩn đầu ra học phần"])
    f.node(1100,388,208,70,"PLO",["Chuẩn đầu ra CTĐT"],accent=P.TEAL)
    f.arrow([(1204,288),(1204,388)],"ánh xạ I / T / U",(1204,338),color=P.TEAL)
    f.node(1100,548,208,80,"AssessmentComponent",["Thành phần đánh giá"])
    f.arrow([(1308,588),(1324,588),(1324,254),(1308,254)])
    f.note(1104,652,"AssessmentComponent → CLO",size=10)
    return f


def modules():
    f=Figure("05","Kiến trúc phân tầng và tổ chức Module (Backend · Frontend · Mobile)",
             "Ba cấu trúc độc lập · Mũi tên biểu diễn chiều phụ thuộc trong từng ứng dụng",height=820)
    for x,title,path in [(28,"Backend — Modular Monolith","source/backend/src/"),
                          (472,"Frontend — Feature-based SPA","source/frontend/src/"),
                          (916,"Mobile dDUT — Clean Architecture","dut-curiculum-app/lib/")]:
        f.group(x,100,416,658,title,dashed=False,fill=P.WHITE)
        f.note(x+18,152,path,size=12)
    f.node(48,184,376,246,"features/ · 33 modules",
           ["Auth & RBAC", "Org & Courses", "Programs & Curriculum", "Outcomes & Syllabus",
            "ChangeRequest & Approval", "Portal, Students & Sync"])
    f.node(48,470,376,102,"shared/",["auth/ · authz/ · prisma/","queue/ · session/ · filter/"],accent=P.GRAY)
    f.arrow([(236,430),(236,470)])
    for y,title in [(608,"Controller"),(656,"Service"),(704,"Prisma ORM")]:
        f.node(116,y,240,32,title)
    f.arrow([(236,640),(236,656)])
    f.arrow([(236,688),(236,704)])
    f.node(492,184,376,246,"features/ · 29 modules · 77 pages",
           ["api/", "hooks/", "components/", "pages/", "schema/"])
    f.node(492,470,376,102,"shared/",["design-system/ · layout/","api/schema.d.ts · forms/"],accent=P.GRAY)
    f.arrow([(680,430),(680,470)])
    f.node(492,622,376,94,"Thư viện giao diện & dữ liệu",["TanStack Query + AntD 6 + AntV G6"])
    f.node(936,184,376,106,"Presentation",["Screens · Cubit/BLoC · GoRouter"])
    f.node(936,346,376,106,"Domain",["Models · UseCases · Repo Interface"])
    f.node(936,508,376,106,"Data",["DTOs · Dio + CookieJar · RepoImpl"])
    f.arrow([(1124,290),(1124,346)],"Phụ thuộc",(1124,318))
    f.arrow([(1124,508),(1124,452)],"Phụ thuộc",(1124,480))
    f.node(936,664,376,72,"core/",["network/ · di/"],accent=P.GRAY)
    return f


def usecases():
    f=Figure("06","Phân rã chức năng và phạm vi 6 vai trò (R1–R6)",
             "Quyền thao tác gắn với vai trò đang hoạt động và phạm vi được phân công",height=850)
    systems=[("Tổ chức & phân quyền","Đơn vị · Tài khoản · Vai trò",["Quản trị","—","—","—","—","—"]),
             ("Học phần & ĐCCT","Danh mục · Đề cương 20 mục",["Quản lý","Xem theo khoa","Xem theo CTĐT","Điều phối theo NCM","Soạn và đề xuất","Tra cứu"]),
             ("CTĐT & chuẩn đầu ra","Khung CTĐT · PLO–CLO",["Quản lý / đề xuất","Xem theo khoa","Thiết kế / đề xuất","Đề xuất CLO","Đề xuất CLO","Xem theo khóa"]),
             ("Đề xuất & phê duyệt","Hai nhánh · Tối đa 4 cấp duyệt",["Phê duyệt Cấp 4","Duyệt Cấp 3","Duyệt Cấp 2 song song","Duyệt Cấp 1","Tạo đề xuất HP/ĐCCT","—"]),
             ("Phiên bản & khóa học","Ban hành · Lịch sử · Gán khóa",["Ban hành / gán khóa","Xem / so sánh","Xem / so sánh","Xem / so sánh","Xem / so sánh","Xem theo khóa"]),
             ("Sinh viên & tốt nghiệp","Cổng sinh viên · Tích hợp dDUT",["Xét tốt nghiệp theo lô","—","Tra cứu CTĐT","—","—","Tra cứu cá nhân"])]
    role_names=["R1 · Phòng ĐT","R2 · LĐ khoa","R3 · GĐ CTĐT","R4 · ĐP NCM","R5 · Giảng viên","R6 · Sinh viên"]
    for i,(title,sub,rights) in enumerate(systems):
        x,y=28+(i%3)*444,104+(i//3)*350
        f.group(x,y,416,326,"",dashed=False,fill=P.WHITE)
        f.note(x+18,y+30,f"{i+1:02d}  {title}",size=17,color=P.INK,weight=700)
        f.note(x+18,y+54,sub)
        for j,(role,right) in enumerate(zip(role_names,rights)):
            cy=y+88+j*38
            if j == 0:
                f.node(x+16,cy-19,130,38,"R1",["Phòng ĐT & BĐCL"],accent=P.DARK)
            else:
                f.node(x+16,cy-13,130,27,role,accent=P.DARK)
            if right!="—":
                f.arrow([(x+146,cy),(x+174,cy)])
            f.note(x+188,cy+4,right,size=11.5,color=P.INK)
    f.note(28,810,"HP: học phần · ĐP NCM: điều phối nhóm chuyên môn · —: không thuộc phạm vi chức năng",size=11)
    return f


def approval():
    f=Figure("07","Sơ đồ tuần tự quy trình Đề xuất – Phê duyệt đa cấp",
             "Nhánh HP/ĐCCT: R4 → R3 → R2 → R1 · Nhánh CTĐT/PLO: R3 đề xuất → R2 → R1",height=860)
    xs=[140,356,572,788,1004,1220]
    actors=[("Người đề xuất (R5/R3)","GV / Giám đốc CTĐT"),("NestJS API","Điều phối nghiệp vụ"),
            ("Cấp 1 (R4)","Điều phối NCM"),("Cấp 2 (R3 song song)","Giám đốc CTĐT"),
            ("Cấp 3 (R2 Khoa)","Duyệt nhóm Khoa"),("Cấp 4 (R1 PĐT)","Phê duyệt cuối")]
    for x,(title,sub) in zip(xs,actors):
        f.node(x-104,96,208,62,title,[sub],accent=P.DARK)
    messages, boundaries = [], []
    def msg(a,b,y,label,**kw):
        f.arrow([(xs[a],y),(xs[b],y)],label,((xs[a]+xs[b])/2,y-12),**kw)
        messages.append(y)
    def selfcall(y,label):
        f.arrow([(356,y),(392,y),(392,y+20),(356,y+20)])
        f.label(408 + (len(label)*6.4 + 16)/2,y+8,label)
        messages.extend([y,y+20])
    def frame(y,h,label,color=P.GRAY):
        f.group(28,y,1304,h,"",fill="none",stroke=color)
        f.label(260,y+12,label,color=color)
        boundaries.extend([y,y+h])
    msg(0,1,198,"Tạo đề xuất")
    selfcall(228,"Sinh Working Copy")
    msg(0,1,286,"Gửi duyệt")
    frame(312,76,"ALT [Nhánh HP / ĐCCT]")
    msg(2,1,366,"R4 duyệt Cấp 1")
    frame(406,150,"ALT [Khối bắt buộc Cấp 2]")
    msg(3,1,454,"R3 duyệt song song")
    f.label(268,492,"ELSE [Khối GDĐC miễn Cấp 2]")
    msg(1,4,534,"Chuyển thẳng Cấp 3")
    msg(4,1,592,"R2 duyệt Cấp 3")
    msg(5,1,632,"R1 phê duyệt cuối + upload văn bản")
    selfcall(666,"Transaction áp dụng & Ban hành phiên bản")
    msg(1,0,724,"Gửi thông báo",dashed=True)
    frame(750,74,"ALT [Hoàn trả]",P.RED)
    msg(1,0,800,"Trả về chỉnh sửa",color=P.RED,dashed=True)
    # Lifelines are guides. Gaps around messages avoid visible line crossings.
    guides=[]
    for x in xs:
        y0=158
        gaps = [(y-26,y+7) for y in set(messages)] + [(y-5,y+5) for y in boundaries]
        for start,end in sorted(gaps):
            if start>y0:
                guides.append(f'<path d="M {x} {y0} L {x} {start}" fill="none" stroke="{P.BORDER}" stroke-dasharray="4 4"/>')
            y0=max(y0,end)
        guides.append(f'<path d="M {x} {y0} L {x} 832" fill="none" stroke="{P.BORDER}" stroke-dasharray="4 4"/>')
    f.parts[2:2]=guides
    return f


def states():
    f=Figure("08","Máy trạng thái ProgramVersion và ChangeRequest",
             "Trạng thái của phiên bản CTĐT và vòng đời đề xuất thay đổi",height=790)
    f.group(28,100,1304,246,"ProgramVersion",dashed=False,fill=P.WHITE)
    for x,title,col in [(110,"DRAFT",P.BLUE),(560,"RELEASED",P.TEAL),(1010,"HISTORICAL",P.GRAY)]:
        f.node(x,166,240,64,title,accent=col,state=True)
    f.arrow([(350,198),(560,198)],"Ban hành",(455,198))
    f.arrow([(800,198),(1010,198)],"Thay thế",(905,198),color=P.TEAL)
    f.arrow([(680,230),(680,292),(230,292),(230,230)],"Nhân bản nháp mới",(455,292))
    f.group(28,382,1304,352,"ChangeRequest",dashed=False,fill=P.WHITE)
    f.node(110,452,240,64,"DRAFT",state=True)
    f.node(550,452,280,64,"PENDING (L1→L4)",state=True)
    f.node(1030,452,240,64,"APPROVED",state=True,accent=P.TEAL)
    f.node(110,626,240,64,"CANCELLED",state=True,accent=P.GRAY)
    f.node(550,626,280,64,"RETURNED",state=True,accent=P.RED)
    f.arrow([(350,484),(550,484)],"Gửi duyệt",(450,484))
    f.arrow([(830,484),(1030,484)],"Duyệt cuối",(930,484),color=P.TEAL)
    f.arrow([(230,516),(230,626)],"Hủy nháp",(230,572),color=P.GRAY)
    f.arrow([(602,516),(602,626)],"Hoàn trả",(602,572),color=P.RED)
    f.arrow([(778,626),(778,516)],"Gửi lại",(778,572))
    f.arrow([(550,516),(510,516),(510,600),(350,600),(350,626)],"Rút đề xuất",(428,600),color=P.GRAY)
    f.arrow([(550,660),(462,660),(462,712),(350,712),(350,690)],"Hủy đề xuất",(406,712),color=P.GRAY)
    f.note(28,758,"L1–L4: các cấp duyệt được áp dụng; bỏ qua cấp được miễn theo nhánh và khối kiến thức.",size=11)
    return f


def erd_academic():
    f=Figure("09a","ERD Cụm 1: Tổ chức, Học phần, ĐCCT và CTĐT – Chuẩn đầu ra",
             "PK: khóa chính · FK: khóa ngoại · UK: duy nhất · Kiểu dữ liệu rút gọn",height=860)
    xs=[28,364,700,1036]
    w=296
    f.note(28,96,"01 · Tổ chức & phân công",size=12,weight=700)
    for x,name,fields in [
        (xs[0],"OrgUnit",["PK id : cuid","UK code : varchar","FK parentId : cuid?"]),
        (xs[1],"User",["PK id : cuid","FK orgUnitId : cuid","status : enum"]),
        (xs[2],"RoleAssignment",["PK id : cuid","FK userId / roleId : cuid","revokedAt : datetime?"]),
        (xs[3],"SubjectGroup",["PK id : cuid","FK orgUnitId : cuid","UK code : varchar"])]:
        f.table(x,134,w,name,fields)
    f.arrow([(324,180),(364,180)],"1:N",(344,166))
    f.arrow([(660,180),(700,180)],"1:N",(680,166))
    f.arrow([(176,134),(176,112),(1184,112),(1184,134)],"1:N",(850,112))
    f.note(28,280,"02 · Học phần & đề cương chi tiết",size=12,weight=700)
    for x,name,fields in [
        (xs[0],"KnowledgeBlock",["PK id : cuid","UK code : varchar","requiresLevel2 : boolean"]),
        (xs[1],"Course",["PK id : cuid","FK kbId / groupId : cuid","isCore : boolean"]),
        (xs[2],"CourseLecturer",["PK id : cuid","FK courseId / userId : cuid","isPrimary : boolean"])]:
        f.table(x,324,w,name,fields)
    f.table(xs[3],324,w,"Syllabus",["PK id : cuid","FK courseId : cuid","version : int · 20 mục"])
    f.table(xs[3],466,w,"CLO",["PK id : cuid","FK syllabusId : cuid","code : varchar · bloom : enum"])
    f.arrow([(324,370),(364,370)],"1:N",(344,356))
    f.arrow([(660,370),(700,370)],"1:N",(680,356))
    f.arrow([(512,324),(512,300),(1184,300),(1184,324)],"1:N",(850,300))
    f.arrow([(1184,406),(1184,466)],"1:N",(1210,436))
    f.note(28,580,"03 · CTĐT & ánh xạ PLO–CLO",size=12,weight=700)
    f.table(xs[0],600,w,"Major",["PK id : cuid","FK orgUnitId : cuid","UK code : varchar"])
    f.table(xs[1],600,w,"Program",["PK id : cuid","FK majorId : cuid","UK code : varchar"])
    f.table(xs[2],600,w,"ProgramVersion",["PK id : cuid","FK programId : cuid","status : enum"])
    f.table(xs[3],600,w,"CurriculumItem",["PK id : cuid","FK versionId / courseId : cuid","FK trackId : cuid?"])
    f.table(xs[3],732,w,"PLO / CLOPLOMapping",["PK id · FK versionId : cuid","FK cloId / ploId : cuid","level : enum I / T / U"])
    f.arrow([(324,646),(364,646)],"1:N",(344,632))
    f.arrow([(660,646),(700,646)],"1:N",(680,632))
    f.arrow([(996,646),(1036,646)],"1:N",(1016,632))
    f.arrow([(848,682),(848,778),(1036,778)],"1:N",(948,766))
    f.note(28,784,"FK trong ô thể hiện các tham chiếu liên cụm.",size=11)
    f.note(28,806,"PLO và CLOPLOMapping được ghép trong cùng ô; các đường nối biểu diễn quan hệ 1:N chủ đạo.",size=11)
    return f


def erd_workflow():
    f=Figure("09b","ERD Cụm 2: Đề xuất – Phê duyệt, Khóa học, Sinh viên và Xét tốt nghiệp",
             "PK: khóa chính · FK: khóa ngoại · UK: duy nhất",height=820)
    f.note(28,102,"01 · Đề xuất & phê duyệt",size=12,weight=700)
    f.table(28,152,286,"ChangeRequest",["PK id : cuid","FK proposerId : cuid","type / status : enum"])
    f.table(476,132,286,"ChangeItem",["PK id : cuid","FK requestId : cuid","targetId : cuid"])
    f.table(476,280,286,"ApprovalStep",["PK id : cuid","FK requestId : cuid","level : int 1..4 · status : enum"])
    f.table(1046,152,286,"ApprovalDelegation",["PK id : cuid","FK fromUserId / toUserId : cuid","validTo : datetime"])
    f.table(828,152,168,"User",["PK id : cuid","status : enum"])
    f.arrow([(996,176),(1046,176)],"1:N",(1020,162))
    f.arrow([(996,210),(1046,210)],"1:N",(1020,226))
    f.arrow([(314,174),(476,174)],"1:N",(394,160))
    f.arrow([(314,210),(390,210),(390,322),(476,322)],"1:N",(432,308))
    f.note(814,282,"Ủy quyền theo người dùng và thời hạn.",size=11)
    f.note(814,306,"fromUserId, toUserId → User (N:1).",size=11)
    f.note(28,416,"02 · Khóa học & CTĐT áp dụng",size=12,weight=700)
    f.table(28,450,286,"Cohort",["PK id : cuid","UK code : varchar","intakeYear : int"])
    f.table(476,450,286,"CohortVersion",["PK id : cuid","FK cohortId / versionId : cuid","FK semesterId : cuid"])
    f.arrow([(314,492),(476,492)],"1:N",(394,478))
    f.table(1046,450,286,"ProgramEnrollment",["PK id : cuid","FK studentId / programId : cuid","FK trackId : cuid?"])
    f.note(28,602,"03 · Sinh viên & xét tốt nghiệp",size=12,weight=700)
    f.table(28,644,286,"Student",["PK id : cuid","FK userId / cohortId : cuid","UK code : varchar"])
    f.table(476,644,286,"AcademicResult",["PK id : cuid","FK studentId / courseId : cuid","score4 : decimal · status : enum"])
    f.table(1046,644,286,"GraduationAudit",["PK id : cuid","FK studentId / versionId : cuid","outcome : enum"])
    f.arrow([(314,686),(476,686)],"1:N",(394,672))
    f.arrow([(314,714),(380,714),(380,758),(1190,758),(1190,726)],"1:N",(932,758))
    f.arrow([(292,644),(292,574),(906,574),(906,492),(1046,492)],"1:N",(830,574))
    f.arrow([(172,532),(172,562),(260,562),(260,644)],"1:N",(218,562))
    return f


def deployment():
    f=Figure("10","Kiến trúc triển khai thực tế trên OCI và pipeline CI/CD",
             "GitHub Actions → SSH Deploy → Docker Compose trên Oracle Cloud",height=850)
    f.group(28,100,396,688,"CI/CD Pipeline",dashed=False,fill=P.WHITE)
    f.node(56,144,340,64,"Developer",["Đẩy thay đổi lên main"],accent=P.DARK)
    f.node(56,248,340,64,"GitHub (branch main)",accent=P.DARK)
    f.arrow([(226,208),(226,248)])
    f.group(48,358,356,398,"GitHub Actions",dashed=False,fill=P.WHITE)
    f.arrow([(226,312),(226,404)])
    f.node(68,404,316,72,"paths-filter",["Theo phần mã thay đổi"])
    f.node(68,526,316,72,"Build, Lint & Test",["BE / FE / TF"])
    f.node(68,664,316,62,"SSH Deploy",["git archive"])
    f.arrow([(226,476),(226,526)])
    f.arrow([(226,598),(226,664)])
    f.group(492,100,840,688,"Oracle Cloud · VM.Standard.A1.Flex · Ubuntu 24.04 ARM",dashed=False,fill=P.WHITE)
    f.node(532,144,760,80,"HTTPS · Internet",["ctdt.oguri-lab.io.vn · Let's Encrypt TLS"],accent=P.DARK)
    f.group(520,280,784,346,"Docker Compose · ctdt-production",bottom=True,fill=P.WHITE)
    f.node(548,310,268,76,"caddy",["Caddy Reverse Proxy · SPA + TLS"],accent=P.DARK)
    f.node(948,310,328,76,"api",["NestJS + BullMQ + Chromium"])
    f.arrow([(816,348),(948,348)],"REST API /api/*",(882,348))
    f.arrow([(682,224),(682,310)])
    f.arrow([(384,695),(458,695),(458,418),(520,418)],"SSH",(458,558))
    f.node(548,474,228,84,"migrate",["Prisma one-shot"])
    f.node(832,474,228,84,"postgres",["PostgreSQL 18 ICU"],accent=P.TEAL)
    f.node(1116,474,160,84,"redis",["Redis 8 AOF"],accent=P.AMBER)
    f.arrow([(776,516),(832,516)],"DDL",(804,502),color=P.TEAL)
    f.arrow([(1000,386),(1000,432),(946,432),(946,474)],"ORM",(962,432),color=P.TEAL)
    f.arrow([(1196,386),(1196,474)],"BullMQ",(1196,432),color=P.AMBER)
    f.node(532,674,370,78,"Healthcheck & Auto-Rollback",["/api/health · 3 releases"],accent=P.RED)
    f.arrow([(600,386),(600,418),(532,418),(532,642),(718,642),(718,674)],
            "/api/health",(618,642),color=P.RED)
    f.node(940,674,352,78,"Backup định kỳ",["F-26 pg_dump · 30 bộ"],accent=P.TEAL)
    f.arrow([(946,558),(946,642),(1116,642),(1116,674)],color=P.TEAL)
    return f


def auth():
    f = Figure("02", "Luồng xác thực Session Cookie & phân quyền RBAC 3 tầng",
               "Session Middleware → CsrfGuard → AuthenticatedGuard → PermissionGuard → ScopeService", height=760)
    f.node(28,142,220,112,"Clients",["Web React SPA", "Mobile Flutter dDUT"],accent=P.DARK)
    f.node(292,142,220,112,"Caddy Reverse Proxy",["HTTPS / TLS 1.3"],accent=P.DARK)
    f.node(556,142,240,112,"express-session",["Session Middleware", "connect-pg-simple"])
    f.group(840,100,492,256,"3 GLOBAL GUARDS · thứ tự thực thi",dashed=False,fill=P.WHITE)
    for i,(title,ln) in enumerate([("1 · CsrfGuard","x-requested-with"),
                                  ("2 · AuthenticatedGuard","Idle 60p · ACTIVE"),
                                  ("3 · PermissionGuard","@RequirePermission · activeRoleCode")]):
        f.node(864,142+i*68,444,52,title,[ln])
        if i<2:
            f.arrow([(1086,194+i*68),(1086,210+i*68)])
    f.arrow([(248,198),(292,198)])
    f.label(138,308,"Cookie: ctdt.sid\nx-requested-with")
    f.arrow([(512,198),(556,198)])
    f.arrow([(796,168),(864,168)])
    f.node(556,304,240,72,"PostgreSQL Session",["Session Cookie: ctdt.sid"],accent=P.TEAL)
    f.arrow([(676,254),(676,304)])
    f.node(28,462,286,94,"/api/v1/*",["X-Api-Key (dDUT Server)","Bỏ qua 3 Global Guards"],accent=P.GRAY)
    f.arrow([(402,254),(402,416),(171,416),(171,462)],
            "API Key bypass",(340,368),dashed=True,color=P.GRAY)
    f.node(410,446,446,126,"Controller / Service + ScopeService",
           ["WHERE theo Khoa / CTĐT / NCM / HP / SV","Chỉ dùng vai trò đang hoạt động"])
    f.arrow([(1086,330),(1086,406),(634,406),(634,446)])
    f.arrow([(314,510),(410,510)],color=P.GRAY,dashed=True)
    f.node(1020,466,312,86,"PostgreSQL 18",["ORM Prisma · Dữ liệu nghiệp vụ"],accent=P.TEAL)
    f.arrow([(856,510),(1020,510)],"WHERE",(938,510),color=P.TEAL)
    for x,title,ln in [(28,"Tầng 1 · Vai trò","RoleAssignment · activeRoleCode"),
                       (474,"Tầng 2 · Quyền thao tác","PermissionGuard · @RequirePermission"),
                       (920,"Tầng 3 · Phạm vi dữ liệu","ScopeService · điều kiện WHERE")]:
        f.node(x,622,412,76,title,[ln],accent=P.TEAL)
    return f


def context():
    f = Figure("03", "Sơ đồ ngữ cảnh hệ thống (C4 Context)",
               "Vai trò sử dụng, hệ thống trung tâm và các hệ thống bên ngoài",height=800)
    actors = [("Phòng ĐT & BĐCL (R1)","Quản trị · Phê duyệt cuối"),
              ("Ban Lãnh đạo Khoa (R2)","Phê duyệt Cấp 3"),
              ("Giám đốc CTĐT (R3)","Thiết kế CTĐT · Duyệt Cấp 2"),
              ("Điều phối NCM & GV (R4–R5)","R4–R5 · Duyệt C1 · Phân công · ĐCCT"),
              ("Sinh viên (R6)","Tra cứu cá nhân")]
    f.group(476,108,414,616,"HỆ THỐNG QUẢN LÝ CTĐT ĐHBK",dashed=False)
    f.node(500,330,366,130,"Hệ thống Quản lý CTĐT ĐHBK",
           ["Web React + API NestJS + App dDUT", "PLO–CLO · Đề xuất · Phê duyệt", "Phiên bản · Xét tốt nghiệp"])
    f.bus([(460,168),(460,656)])
    for i,(title,sub) in enumerate(actors):
        y=120+i*122
        f.node(28,y,286,96,title,[sub],person=True)
        f.arrow([(314,y+48),(460,y+48)])
    f.arrow([(460,396),(500,396)])
    systems=[(154,"CSDL Trường ĐHBK","Read-only Sync"),
             (358,"SMTP Server","Email nhắc hạn"),
             (546,"Hệ thống dDUT Trường","/api/v1 API Key")]
    f.arrow([(866,362),(926,362),(926,198),(1040,198)],"Đồng bộ",(980,198),dashed=True,color=P.GRAY)
    f.arrow([(866,402),(1040,402)],"SMTP",(950,402),dashed=True,color=P.GRAY)
    f.arrow([(866,442),(926,442),(926,590),(1040,590)],"REST API",(980,590),color=P.GRAY)
    for y,title,sub in systems:
        f.node(1040,y,292,88,title,[sub],accent=P.GRAY)
    f.note(500,528,"Phạm vi: quản lý CTĐT, học phần và đề cương",size=12)
    f.note(500,552,"NCM: nhóm chuyên môn · BĐCL: bảo đảm chất lượng",size=11)
    return f


def container():
    f = Figure("04", "Sơ đồ kiến trúc Container (C4 Container)",
               "Ứng dụng khách → Reverse Proxy → REST API & Worker → Dữ liệu",height=800)
    f.node(164,108,410,80,"Web Browser",["React 19 · AntD 6 · G6"],accent=P.DARK)
    f.node(786,108,410,80,"Mobile Android dDUT",["Flutter 3.50 · BLoC · Dio"],accent=P.DARK)
    f.group(28,270,1304,256,"TẦNG XỬ LÝ",bottom=True,fill=P.WHITE)
    f.bus([(369,188),(369,228)])
    f.bus([(991,188),(991,228),(190,228)])
    f.arrow([(190,228),(190,294)],"HTTPS",(190,258))
    f.node(60,294,260,92,"Caddy Reverse Proxy",["HTTPS + React SPA"],accent=P.DARK)
    f.node(400,294,452,164,"NestJS 12 API",
           ["33 Modules + BullMQ + Chromium","292 Endpoints · Controller · Service · Prisma ORM", "Session Cookie · RBAC · ScopeService"])
    f.node(1000,294,300,164,"migrate",["Prisma deploy"],accent=P.GRAY)
    f.arrow([(320,340),(400,340)],"REST API",(360,340))
    f.group(28,610,1304,148,"TẦNG DỮ LIỆU",bottom=True,fill=P.WHITE)
    f.node(60,632,310,80,"Redis 8",["BullMQ Queue · AOF"],accent=P.AMBER)
    f.node(504,632,310,80,"File Storage (Volume)",["ĐCCT ký · Văn bản duyệt"],accent=P.TEAL)
    f.node(948,632,352,80,"PostgreSQL 18",["68 bảng · Session · ICU vi-VN"],accent=P.TEAL)
    f.arrow([(470,458),(470,566),(215,566),(215,632)],"BullMQ",(330,566),color=P.AMBER)
    f.arrow([(659,458),(659,632)],"Tệp đính kèm",(659,570),color=P.TEAL)
    f.arrow([(802,458),(802,548),(1124,548),(1124,632)],"ORM",(960,548),color=P.TEAL)
    f.arrow([(1230,458),(1230,632)],"DDL",(1230,570),color=P.TEAL)
    return f


BUILDERS = {
    "01-obe-architecture": obe,
    "02-auth-rbac-flow": auth,
    "03-c4-context": context,
    "04-c4-container": container,
    "05-module-architecture": modules,
    "06-usecase-overview": usecases,
    "07-sequence-approval": approval,
    "08-state-machines": states,
    "09a-erd-academic": erd_academic,
    "09b-erd-workflow-student": erd_workflow,
    "10-deployment-cicd": deployment,
}

FORBIDDEN = ("Ngăn xếp công nghệ", "Dựng & kiểm tra", "Kiểm tra sống", "Tự hoàn tác",
             "Đầu cuối", "Lọc thay đổi", "Cổng HTTPS")

# Superseded generated figures, confined to the explicitly authorized SVG folder.
RETIRED = ("01-c4-context", "02-c4-container", "03-usecase-overview",
           "04-sequence-approval", "05-state-machines", "06-erd-core", "07-deployment-cicd")


def validate_text(root, routes):
    """Measure native Segoe UI/Consolas widths on Windows, without a GUI.

    The SVGs use native text, not outlines. GDI at 64x provides a useful font
    clearance check before the separate Chromium rasterization step. It does
    not substitute for a browser visual audit. Other platforms retain all
    geometry/XML checks and can perform text checks in their rasterizer.
    """
    if sys.platform != "win32":
        return 0
    import ctypes
    from ctypes import wintypes as W

    gdi = ctypes.WinDLL("gdi32", use_last_error=True)
    gdi.CreateCompatibleDC.argtypes = [W.HDC]
    gdi.CreateCompatibleDC.restype = W.HDC
    gdi.CreateFontW.argtypes = [ctypes.c_int]*5 + [W.DWORD]*8 + [W.LPCWSTR]
    gdi.CreateFontW.restype = W.HANDLE
    gdi.SelectObject.argtypes = [W.HDC, W.HANDLE]
    gdi.SelectObject.restype = W.HANDLE
    gdi.GetTextExtentPoint32W.argtypes = [W.HDC, W.LPCWSTR, ctypes.c_int, ctypes.POINTER(W.SIZE)]
    gdi.DeleteObject.argtypes = [W.HANDLE]
    gdi.DeleteDC.argtypes = [W.HDC]
    dc, fonts, boxes = gdi.CreateCompatibleDC(None), {}, []
    assert dc, "Cannot create font measurement DC"
    original = None
    try:
        for t in root.iter(NS + "text"):
            value = t.text or ""
            if not value:
                continue
            size = float(t.get("font-size", "12"))
            family = t.get("font-family", FONT).split(",")[0].strip(" '\"")
            weight = int(t.get("font-weight", "400"))
            key = size, family, weight
            if key not in fonts:
                fonts[key] = gdi.CreateFontW(-round(size*64),0,0,0,weight,0,0,0,1,0,0,4,0,family)
                assert fonts[key], key
            previous = gdi.SelectObject(dc, fonts[key])
            if original is None:
                original = previous
            extent = W.SIZE()
            assert gdi.GetTextExtentPoint32W(dc,value,len(value),ctypes.byref(extent))
            width = extent.cx/64
            x,y = float(t.get("x")),float(t.get("y"))
            if t.get("text-anchor") == "middle":
                x -= width/2
            # Conservative vertical envelope around the SVG baseline.
            box = x,y-size*1.08,width,size*1.35
            boxes.append((t,value,box))
        w,h = float(root.get("width")),float(root.get("height"))
        for t,value,(x,y,tw,th) in boxes:
            assert 0 <= x and x+tw <= w and 0 <= y and y+th <= h, f"Text outside canvas: {value}"
        lookup = {id(t):(value,box) for t,value,box in boxes}
        shielded = set()
        for group in root.iter(NS+"g"):
            if "data-node" in group.attrib:
                x,y,w,h = map(float,group.get("data-box").split(","))
            elif "data-label" in group.attrib:
                rect = group.find(NS+"rect")
                x,y,w,h = (float(rect.get(a)) for a in ("x","y","width","height"))
            else:
                continue
            for t in group.iter(NS+"text"):
                shielded.add(id(t))
                value,(tx,ty,tw,th) = lookup[id(t)]
                assert tx >= x+1 and tx+tw <= x+w-1 and ty >= y and ty+th <= y+h, f"Text exceeds its box: {value}"
        for t,value,(tx,ty,tw,th) in boxes:
            if id(t) in shielded:
                continue
            for route in routes:
                for a,b in zip(route,route[1:]):
                    assert not inside_segment(a,b,(tx-2,ty-2,tw+4,th+4)), f"Connector crosses text: {value}"
        for (_,av,a),(_,bv,b) in combinations(boxes,2):
            dx = min(a[0]+a[2],b[0]+b[2])-max(a[0],b[0])
            dy = min(a[1]+a[3],b[1]+b[3])-max(a[1],b[1])
            assert dx <= 1.5 or dy <= 1.5, f"Overlapping text: {av} / {bv}"
        return len(boxes)
    finally:
        if original:
            gdi.SelectObject(dc,original)
        for font in fonts.values():
            gdi.DeleteObject(font)
        gdi.DeleteDC(dc)


def main():
    output = HERE / "svg"
    output.mkdir(parents=True, exist_ok=True)
    rendered = []
    for name, builder in BUILDERS.items():
        figure = builder()
        svg = figure.svg()
        root = ET.fromstring(svg)
        w, h = int(root.attrib["width"]), int(root.attrib["height"])
        assert 1200 <= w <= 1360 and 620 <= h <= 860, (name, w, h)
        assert root.attrib["viewBox"] == f"0 0 {w} {h}"
        assert all(term not in svg for term in FORBIDDEN), name
        text_count = validate_text(root, figure.routes)
        for path in root.iter(NS + "path"):
            if "marker-end" not in path.attrib:
                continue
            assert re.fullmatch(r"[ML\d.\s-]+", path.attrib["d"]), path.attrib["d"]
            coords = list(map(float, re.findall(r"-?\d+(?:\.\d+)?", path.attrib["d"])))
            pts = list(zip(coords[::2], coords[1::2]))
            assert all(a[0] == b[0] or a[1] == b[1] for a,b in zip(pts,pts[1:])), name
        rendered.append((name,svg,w,h,len(figure.routes),text_count))
    assert len(rendered) == 11
    # Validate the complete set before replacing any output.
    for name,svg,w,h,routes,text_count in rendered:
        (output / f"{name}.svg").write_text(svg,encoding="utf-8")
        print(f"OK {name}.svg: {w} x {h}; {routes} orthogonal routes; {text_count} measured text lines; PNG 2x: {2*w} x {2*h}")
    for name in RETIRED:
        target = output / f"{name}.svg"
        assert target.resolve().parent == output.resolve()
        target.unlink(missing_ok=True)
    print("Validated 11 SVGs: dimensions, XML, orthogonality, lanes, crossings, node/label clearance, terminology, native font bounds.")


if __name__ == "__main__":
    main()
