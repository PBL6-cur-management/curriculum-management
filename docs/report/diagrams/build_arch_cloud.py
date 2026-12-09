"""Build five self-contained, precisely routed architecture SVGs (stdlib only).

Run: python docs/report/diagrams/build_arch_cloud.py

Layout plan: actor/system/external context; three-tier container view; three
independent source-code columns; nested OCI/VCN/VM boundaries with separate
private-service and NFS corridors; two left-to-right CI/CD swimlanes.
All artwork is inline vector geometry. No network, raster assets, generated
captions, timestamps, or changes to the other diagram builders are required.
The only writes are the five named SVGs beside this script. Validate node
separation, connector clearance/crossings, margins, and XML before writing.
"""

from __future__ import annotations

from html import escape
from itertools import combinations
from pathlib import Path
from xml.etree import ElementTree as ET


INK = "#1E293B"
BLUE = "#0F4C81"
TEAL = "#0D9488"
AMBER = "#B45309"
RED = "#DC2626"
GREEN = "#15803D"
GRAY = "#64748B"
LINE = "#94A3B8"
BORDER = "#CBD5E1"
ICE = "#EFF7FD"
FONT = "Arial"
OUT = Path(__file__).resolve().parent / "svg"
NS = "{http://www.w3.org/2000/svg}"


# Each icon is actual SVG geometry, with a common 32-unit coordinate system.
# Vendor silhouettes are intentionally simplified for legibility at print size.
ICONS = {
    "person": '<circle cx="16" cy="8" r="5"/><path d="M6 29v-6a10 10 0 0 1 20 0v6M11 29v-7m10 7v-7"/>',
    "users": '<circle cx="16" cy="9" r="4"/><circle cx="6" cy="12" r="3"/><circle cx="26" cy="12" r="3"/><path d="M8 28v-5a8 8 0 0 1 16 0v5ZM2 26v-5a5 5 0 0 1 5-5m23 10v-5a5 5 0 0 0-5-5"/>',
    "browser": '<rect x="2" y="4" width="28" height="24" rx="3"/><path d="M2 11h28"/><circle cx="6" cy="7.5" r=".7" fill="currentColor"/><circle cx="10" cy="7.5" r=".7" fill="currentColor"/><path d="m12 17-4 3 4 3m8-6 4 3-4 3m-3-8-2 10"/>',
    "mobile": '<rect x="8" y="1.5" width="16" height="29" rx="3"/><path d="M13 5h6M9 24h14"/><circle cx="16" cy="27" r=".8" fill="currentColor"/>',
    "cloud": '<path d="M8 25a7 7 0 0 1-1-14 9 9 0 0 1 17-2 8 8 0 0 1 0 16Z"/><path d="M11 17h10m-7-4-4 4 4 4m4-8 4 4-4 4"/>',
    "oci": '<rect x="1" y="7" width="30" height="18" rx="9" stroke-width="3.5"/><path d="M10 16h12" stroke-width="3"/>',
    "network": '<rect x="11" y="2" width="10" height="8" rx="1"/><rect x="1" y="23" width="10" height="7" rx="1"/><rect x="21" y="23" width="10" height="7" rx="1"/><path d="M16 10v7H6v6m10-6h10v6"/>',
    "balance": '<path d="M2 16h9m-4-4 4 4-4 4m4-4h7V6h11m-5-4 5 4-5 4M18 16v10h11m-5-4 5 4-5 4"/>',
    "server": '<rect x="4" y="2" width="24" height="28" rx="3"/><path d="M4 11h24M4 21h24M16 7h7M16 16h7M16 26h7"/><circle cx="9" cy="6.5" r="1" fill="currentColor"/><circle cx="9" cy="16" r="1" fill="currentColor"/><circle cx="9" cy="26" r="1" fill="currentColor"/>',
    "scale": '<path d="M3 14V3h11M3 3l10 10m16 5v11H18m11 0L19 19M18 3h11v11M29 3 19 13M3 18v11h11M3 29l10-10"/>',
    "lock": '<rect x="5" y="13" width="22" height="17" rx="3"/><path d="M10 13V8a6 6 0 0 1 12 0v5m-6 7v4"/><circle cx="16" cy="19" r="1.4" fill="currentColor"/>',
    "nestjs": '<path d="M27 9c-1-4-5-6-9-5l-1-3-3 4C7 5 3 9 3 15c0 4 2 6 6 7l-2 4 6-1c4 5 12 4 15-2-3 2-6 1-7-1 7-1 10-7 8-12l-3 4-3-2Z" fill="currentColor" stroke="none"/><path d="m9 12 4-2-1 4m5 3c3 1 5 0 7-2" stroke="#FFFFFF" stroke-width="1.4"/>',
    "postgres": '<path d="M9 25C4 23 2 14 4 7 6 1 12 2 16 4 22 1 29 3 29 10c0 7-3 13-7 13l-1 6c-1 3-6 2-6-1l1-11M9 8c-3 5-1 12 3 12l4-3m7-9c2 4 1 9-2 11m-5-2 4 2 1-7c-1-5-6-6-9-3m-3 16c4 1 6-1 6-4"/><circle cx="12" cy="12" r=".8" fill="currentColor"/><circle cx="22" cy="11" r=".8" fill="currentColor"/>',
    "database": '<path d="M3 8v17c0 7 26 7 26 0V8M3 16c0 7 26 7 26 0M3 24c0 7 26 7 26 0"/><ellipse cx="16" cy="8" rx="13" ry="5"/>',
    "redis": '<path d="m2 22 14-6 14 6-14 7Zm0-7 14-6 14 6-14 7Zm0-7 14-6 14 6-14 7Z" fill="currentColor" stroke="#FFFFFF" stroke-width="1.1"/><path d="m9 7 4-1 3 1-3 2Zm10 1 3-1 3 1-3 2" fill="#FFFFFF" stroke="none"/>',
    "worker": '<path d="m16 1 13 7v16l-13 7L3 24V8Z"/><path d="M10 22V11l12 11V11" stroke-width="2.6"/>',
    "folder": '<path d="M2 10V6a3 3 0 0 1 3-3h7l4 5h11a3 3 0 0 1 3 3v16H2Zm0 2h28M9 19h14m-14 4h8"/>',
    "mail": '<rect x="2" y="5" width="28" height="22" rx="3"/><path d="m3 7 13 11L29 7M3 26l9-10m17 10-9-10"/>',
    "api": '<path d="m10 6-8 10 8 10m12-20 8 10-8 10M19 3l-6 26"/>',
    "package": '<path d="m16 2 14 7v15l-14 7L2 24V9Zm0 14v15M2 9l14 7 14-7M9 5l14 7v7"/>',
    "layers": '<path d="m2 9 14-7 14 7-14 7Zm0 7 14 7 14-7M2 23l14 7 14-7"/>',
    "prisma": '<path d="M12 2 29 27 5 31 2 24Z"/><path d="m12 2 9 26-16 3"/>',
    "react": '<circle cx="16" cy="16" r="2" fill="currentColor"/><ellipse cx="16" cy="16" rx="15" ry="6"/><ellipse cx="16" cy="16" rx="15" ry="6" transform="rotate(60 16 16)"/><ellipse cx="16" cy="16" rx="15" ry="6" transform="rotate(120 16 16)"/>',
    "flutter": '<path d="m20 1-17 17 6 6L32 1Zm-3 19 6-6h9L21 25Zm0 0 12 12h-9l-9-9Z" fill="currentColor" stroke="none"/>',
    "github": '<path d="M16 1a15 15 0 0 0-5 29v-4c-4 1-5-2-5-2-1-2-2-2-2-2-1-1 0-1 0-1 2 0 3 2 3 2 1 2 3 1 4 1 0-1 1-2 1-2-4 0-7-2-7-7 0-2 1-4 2-5 0-1-1-3 0-5 0 0 2-1 5 2a17 17 0 0 1 9 0c3-3 5-2 5-2 1 2 0 4 0 5 2 1 3 3 3 5 0 5-4 7-8 7 1 1 1 2 1 3v5A15 15 0 0 0 16 1Z" fill="currentColor" stroke="none"/>',
    "docker": '<path d="M2 16h23c3 0 4-2 4-4 3 2 3 6-1 7-1 8-9 12-16 10C5 28 2 23 2 16Z"/><path d="M5 11h5v5H5Zm6 0h5v5h-5Zm6 0h5v5h-5ZM11 5h5v5h-5Zm6 0h5v5h-5Zm0-5h5v4h-5Z" fill="currentColor" stroke="#FFFFFF" stroke-width=".8"/><circle cx="7" cy="20" r="1" fill="currentColor"/>',
    "filter": '<path d="M16 2v10M4 30V20a8 8 0 0 1 8-8h8a8 8 0 0 1 8 8v10M16 12v18M1 26l3 4 3-4m6 0 3 4 3-4m6 0 3 4 3-4"/>',
    "check": '<circle cx="16" cy="16" r="13"/><path d="m9 16 5 5 10-11" stroke-width="2.8"/>',
    "ship": '<rect x="2" y="3" width="28" height="26" rx="3"/><path d="m7 10 5 5-5 5m9 1h9"/>',
    "sync": '<path d="M5 12a12 12 0 0 1 21-4l3 4M29 4v8h-8M27 20A12 12 0 0 1 6 24l-3-4m0 8v-8h8"/>',
    "health": '<path d="M2 16h6l4-10 7 21 5-11h6"/><path d="M3 8V3h5m16 0h5v5M3 24v5h5m16 0h5v-5"/>',
    "rollback": '<path d="M8 10a12 12 0 1 1-3 13M1 3v10h10M1 13l7-3M16 9v8l5 3"/>',
    "clock": '<circle cx="16" cy="16" r="13"/><path d="M16 7v10l7 4"/>',
}


def rect(x, y, w, h, fill="white", stroke=BORDER, radius=10, dashed=False):
    dash = ' stroke-dasharray="6 5"' if dashed else ""
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" '
            f'fill="{fill}" stroke="{stroke}" stroke-width="1.5"{dash}/>')


def text(x, y, value, size=15, color=INK, weight=400, anchor="start"):
    return (f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" fill="{color}" '
            f'font-weight="{weight}" text-anchor="{anchor}">{escape(value)}</text>')


def icon(name, x, y, size=32, color=BLUE):
    assert name in ICONS, name
    # Inline paths with explicit paint survive SVG-to-PDF/Office importers that
    # do not implement symbol/currentColor inheritance consistently.
    geometry = ICONS[name].replace("currentColor", color)
    return (f'<g data-icon="{name}" transform="translate({x} {y}) scale({size/32})" '
            f'fill="none" stroke="{color}" stroke-width="1.8" stroke-linecap="round" '
            f'stroke-linejoin="round">{geometry}</g>')


def intersects(a, b):
    return (max(a[0], b[0]) < min(a[0] + a[2], b[0] + b[2])
            and max(a[1], b[1]) < min(a[1] + a[3], b[1] + b[3]))


def enters(a, b, box):
    x, y, w, h = box
    if a[0] == b[0]:
        return x < a[0] < x+w and max(min(a[1], b[1]), y) < min(max(a[1], b[1]), y+h)
    return y < a[1] < y+h and max(min(a[0], b[0]), x) < min(max(a[0], b[0]), x+w)


class Figure:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.parts = []
        self.boxes = []
        self.routes = []

    def add(self, *parts):
        self.parts.extend(parts)

    def frame(self, x, y, w, h, title="", color=BORDER, fill="white", glyph=None,
              title_x=None, title_y=None, dashed=False):
        self.add(rect(x, y, w, h, fill, color, 12, dashed))
        tx, ty = title_x or x+24, title_y or y+31
        if glyph:
            self.add(icon(glyph, tx, ty-22, 28, color))
            tx += 40
        if title:
            self.add(text(tx, ty, title, 17, color if color != BORDER else INK, 650))

    def node(self, x, y, w, h, title, lines=(), glyph=None, color=BLUE, fill="white",
             dashed=False, title_size=17, body_size=14, centered=False, body_color=GRAY):
        self.boxes.append((title, (x, y, w, h)))
        self.add(f'<g data-node="{escape(title, quote=True)}" data-box="{x},{y},{w},{h}">',
                 rect(x, y, w, h, fill, color if not dashed else LINE, 10, dashed))
        if centered:
            if glyph:
                self.add(icon(glyph, x+w/2-22, y+16, 44, color))
            ty = y+84 if glyph else y+32
            title_lines = title.split("\n")
            for i, line in enumerate(title_lines):
                self.add(text(x+w/2, ty+i*23, line, title_size, color, 650, "middle"))
            ty += (len(title_lines)-1)*23
            for i, line in enumerate(lines):
                self.add(text(x+w/2, ty+27+i*23, line, body_size, body_color, anchor="middle"))
        else:
            tx = x+20
            if glyph:
                self.add(icon(glyph, x+18, y+18, 32, color))
                tx = x+62
            self.add(text(tx, y+39, title, title_size, color, 650))
            for i, line in enumerate(lines):
                self.add(text(x+20, y+72+i*23, line, body_size, body_color))
        self.add('</g>')

    def compact(self, x, y, w, h, title, glyph, color=BLUE, size=16, fill="white"):
        self.boxes.append((title, (x, y, w, h)))
        self.add(f'<g data-node="{escape(title, quote=True)}" data-box="{x},{y},{w},{h}">',
                 rect(x, y, w, h, fill, BORDER, 9), icon(glyph, x+16, y+(h-28)/2, 28, color),
                 text(x+58, y+h/2+6, title, size, color, 600), '</g>')

    def cylinder(self, x, y, w, h, title, lines, glyph, color):
        self.boxes.append((title, (x, y, w, h)))
        self.add(f'<g data-node="{escape(title, quote=True)}" data-box="{x},{y},{w},{h}">',
                 f'<path d="M{x} {y+15}V{y+h-15}c0 20 {w} 20 {w} 0V{y+15}" '
                 f'fill="white" stroke="{color}" stroke-width="1.6"/>',
                 f'<ellipse cx="{x+w/2}" cy="{y+15}" rx="{w/2}" ry="15" '
                 f'fill="{ICE if color == BLUE else "#FFF1F2"}" stroke="{color}" stroke-width="1.6"/>',
                 icon(glyph, x+18, y+37, 32, color),
                 text(x+62, y+59, title, 17, color, 650))
        for i, line in enumerate(lines):
            self.add(text(x+20, y+88+i*22, line, 14, GRAY))
        self.add('</g>')

    def arrow(self, points, color=GRAY, dashed=False, head=True):
        points = tuple(points)
        assert all(a != b and (a[0] == b[0] or a[1] == b[1])
                   for a, b in zip(points, points[1:])), points
        self.routes.append(points)
        d = "M" + " L".join(f"{x},{y}" for x, y in points)
        dash = ' stroke-dasharray="5 5"' if dashed else ""
        self.add(f'<path data-route="true" d="{d}" fill="none" stroke="{color}" '
                 f'stroke-width="1.8" stroke-linejoin="round"{dash}/>')
        if head:
            a, b = points[-2:]
            dx, dy = (b[0] > a[0]) - (b[0] < a[0]), (b[1] > a[1]) - (b[1] < a[1])
            bx, by = b[0]-8*dx, b[1]-8*dy
            self.add(f'<path data-arrowhead="true" d="M{b[0]},{b[1]} '
                     f'L{bx-3.5*dy},{by+3.5*dx} L{bx+3.5*dy},{by-3.5*dx}Z" fill="{color}"/>')

    def label(self, x, y, value, color=GRAY, size=13, anchor="middle"):
        # Labels sit beside their routes, never over an opaque masking rectangle.
        self.add(text(x, y, value, size, color, 500, anchor))

    def junction(self, x, y, color=GRAY):
        self.add(f'<circle cx="{x}" cy="{y}" r="3" fill="{color}"/>')

    def validate(self):
        for title, box in self.boxes:
            x, y, w, h = box
            assert x >= 24 and y >= 24 and x+w <= self.w-24 and y+h <= self.h-24, title
        for (ta, a), (tb, b) in combinations(self.boxes, 2):
            assert not intersects(a, b), f"Overlapping nodes: {ta} / {tb}"
        segments = []
        for rid, route in enumerate(self.routes):
            for a, b in zip(route, route[1:]):
                assert 24 <= min(a[0], b[0]) <= max(a[0], b[0]) <= self.w-24
                assert 24 <= min(a[1], b[1]) <= max(a[1], b[1]) <= self.h-24
                for title, box in self.boxes:
                    assert not enters(a, b, box), f"Connector enters {title}: {a}, {b}"
                segments.append((rid, a, b))
        for (i, a, b), (j, c, d) in combinations(segments, 2):
            if i == j:
                continue
            ah, ch = a[1] == b[1], c[1] == d[1]
            if ah == ch:
                axis, off = (0, 1) if ah else (1, 0)
                overlap = min(max(a[axis], b[axis]), max(c[axis], d[axis])) - max(min(a[axis], b[axis]), min(c[axis], d[axis]))
                assert not (a[off] == c[off] and overlap > 0), f"Shared connector segment: {a,b,c,d}"
            else:
                ha, hb, va, vb = (a, b, c, d) if ah else (c, d, a, b)
                p = va[0], ha[1]
                if min(ha[0], hb[0]) <= p[0] <= max(ha[0], hb[0]) and min(va[1], vb[1]) <= p[1] <= max(va[1], vb[1]):
                    assert p in (ha, hb) or p in (va, vb), f"Crossing routes: {a,b,c,d}"

    def svg(self):
        self.validate()
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" '
               f'viewBox="0 0 {self.w} {self.h}" role="img">\n'
               f'<rect width="{self.w}" height="{self.h}" fill="#FFFFFF"/>\n'
               f'<g font-family="{FONT}" text-rendering="optimizeLegibility">\n'
               + "\n".join(self.parts) + '\n</g>\n</svg>\n')
        ET.fromstring(svg)
        return svg


def context():
    f = Figure(1280, 568)
    roles = ["Phòng ĐT & BĐCL (R1)", "Ban Lãnh đạo Khoa (R2)", "Giám đốc CTĐT (R3)",
             "Điều phối NCM & GV (R4–R5)", "Sinh viên (R6)"]
    for i, role in enumerate(roles):
        y = 24+i*108
        f.compact(24, y, 310, 88, role, "person", size=16)
    # The dark band belongs to the system itself; it is not a diagram caption.
    f.boxes.append(("Hệ thống Quản lý CTĐT ĐHBK", (460, 104, 364, 360)))
    f.add('<g data-node="Hệ thống Quản lý CTĐT ĐHBK" data-box="460,104,364,360">',
          rect(460, 104, 364, 360, ICE, BLUE, 12),
          '<path d="M472 104H812a12 12 0 0 1 12 12v78H460v-78a12 12 0 0 1 12-12Z" fill="#0F4C81"/>',
          text(642, 143, "Hệ thống Quản lý CTĐT", 22, "white", 650, "middle"),
          text(642, 174, "ĐHBK", 22, "white", 650, "middle"))
    for y, glyph, title, sub, color in [
        (220, "react", "Web React", "Ứng dụng trên trình duyệt", BLUE),
        (298, "nestjs", "API NestJS", "Nghiệp vụ & tích hợp", RED),
        (376, "mobile", "Mobile dDUT", "Ứng dụng sinh viên", TEAL),
    ]:
        f.add(icon(glyph, 488, y+4, 36, color), text(542, y+22, title, 18, color, 650),
              text(542, y+47, sub, 14, GRAY))
    f.add('</g>')
    for y, title, sub, glyph in [
        (100, "CSDL Trường ĐHBK", "Nguồn dữ liệu đào tạo", "database"),
        (240, "SMTP Server", "Thông báo qua email", "mail"),
        (380, "Hệ thống dDUT Trường", "Tích hợp ứng dụng trường", "api"),
    ]:
        f.node(1000, y, 256, 116, title, [sub], glyph, GRAY, dashed=True, title_size=16, body_size=13)
    for i, target_y in enumerate((136, 176, 284, 392, 432)):
        sy = 68+i*108
        pts = [(334, sy), (384, sy), (384, target_y), (460, target_y)] if sy != target_y else [(334, sy), (460, sy)]
        f.arrow(pts, BLUE)
        f.label(420, target_y-10, "HTTPS", BLUE, 12)
    for y, label in [(158, "Read-only Sync"), (298, "SMTP"), (438, "REST API /api/v1")]:
        f.arrow([(824, y), (1000, y)])
        f.label(912, y-12, label, size=12)
    return f


def containers():
    f = Figure(1320, 800)
    f.frame(24, 24, 1272, 158, "Ứng dụng khách", fill="#F8FAFC")
    f.frame(24, 242, 1272, 260, "Tầng xử lý · Docker Compose", BLUE, ICE,
            "docker", title_x=448, title_y=276)
    f.frame(24, 558, 1272, 218, "Tầng dữ liệu", TEAL, "#F4FBFA")
    f.node(160, 68, 340, 94, "Web Browser", ["React 19 · AntD 6 · G6"], "browser", title_size=19, body_size=15)
    f.node(800, 68, 340, 94, "Mobile Android dDUT", ["Flutter 3.50 · BLoC · Dio"], "mobile", TEAL, title_size=19, body_size=15)
    f.node(80, 304, 290, 90, "Caddy Reverse Proxy", ["HTTPS + React SPA"], "lock", title_size=18)
    f.node(650, 304, 530, 162, "NestJS 12 API", ["33 Modules · 292 Endpoints", "BullMQ · Chromium"], "nestjs", RED, title_size=21, body_size=16)
    f.node(80, 410, 290, 80, "migrate", ["Prisma deploy · one-shot"], "prisma", AMBER, title_size=17)
    f.cylinder(440, 614, 260, 134, "PostgreSQL 18", ["68 bảng · Session", "ICU vi-VN"], "postgres", BLUE)
    f.cylinder(780, 614, 220, 134, "Redis 8", ["BullMQ Queue · AOF"], "redis", RED)
    f.node(1060, 614, 212, 134, "File Storage", ["Volume", "ĐCCT ký · Văn bản duyệt"], "folder", TEAL, title_size=17, body_size=13)
    f.arrow([(330, 162), (330, 200), (160, 200), (160, 304)], BLUE)
    f.label(214, 191, "HTTPS", BLUE)
    f.arrow([(970, 162), (970, 218), (300, 218), (300, 304)], TEAL)
    f.label(700, 207, "HTTPS", TEAL)
    f.arrow([(370, 350), (650, 350)], BLUE)
    f.label(510, 338, "REST API", BLUE, 14)
    f.arrow([(690, 466), (690, 572), (640, 572), (640, 614)], BLUE)
    f.label(712, 532, "ORM", BLUE)
    f.arrow([(900, 466), (900, 614)], RED)
    f.label(940, 537, "BullMQ", RED)
    f.arrow([(1090, 466), (1090, 614)], TEAL)
    f.label(1183, 537, "Tệp đính kèm", TEAL)
    f.arrow([(250, 490), (250, 578), (510, 578), (510, 614)], AMBER)
    f.label(364, 598, "DDL", AMBER)
    return f


def modules():
    f = Figure(1392, 780)
    columns = [
        (24, "Backend — Modular Monolith", "source/backend/src/", "nestjs", RED),
        (480, "Frontend — Feature-based SPA", "source/frontend/src/", "react", BLUE),
        (936, "Mobile dDUT — Clean Architecture", "dut-curiculum-app/lib/", "flutter", TEAL),
    ]
    for x, title, source, glyph, color in columns:
        f.frame(x, 24, 432, 732, color=BORDER, fill="#FAFCFE")
        f.add(icon(glyph, x+24, 46, 34, color), text(x+24, 106, title, 19, color, 650),
              text(x+24, 130, source, 14, GRAY))
    f.node(48, 160, 384, 112, "features/", ["33 modules · Theo miền nghiệp vụ"], "package", RED, title_size=20)
    f.node(48, 326, 384, 130, "shared/", ["auth · authz · prisma", "queue · session"], "layers", RED, title_size=20)
    f.arrow([(240, 272), (240, 326)], RED)
    f.label(292, 306, "Sử dụng", RED)
    f.frame(64, 476, 352, 268, color=BORDER, fill="#F8FAFC", dashed=True)
    f.add(text(240, 500, "Luồng xử lý trong mỗi feature", 15, INK, 600, "middle"))
    for y, title, glyph in [(516, "Controller", "api"), (600, "Service", "layers"), (684, "Prisma ORM", "prisma")]:
        f.compact(96, y, 288, 48, title, glyph, RED, 17)
    for a, b in [(564, 600), (648, 684)]:
        f.arrow([(240, a), (240, b)], RED)
    f.node(504, 160, 384, 180, "features/", ["29 modules · 77 pages", "api · hooks · components", "pages · schema"], "package", BLUE, title_size=20, body_size=16)
    f.node(504, 394, 384, 138, "shared/", ["design-system · layout", "api/schema.d.ts"], "layers", BLUE, title_size=20, body_size=16)
    f.arrow([(696, 340), (696, 394)], BLUE)
    f.label(748, 374, "Sử dụng", BLUE)
    f.node(504, 592, 384, 140, "Nền tảng giao diện", ["TanStack Query", "AntD 6 + AntV G6"], "browser", BLUE, title_size=18, body_size=17)
    f.arrow([(696, 532), (696, 592)], BLUE)
    for y, title, lines, glyph in [
        (160, "Presentation", ["Screens · Cubit/BLoC · GoRouter"], "mobile"),
        (352, "Domain", ["Models · UseCases", "Repo Interface"], "layers"),
        (544, "Data", ["DTOs · Dio + CookieJar", "RepoImpl"], "database"),
    ]:
        f.node(960, y, 384, 124, title, lines, glyph, TEAL, fill="#F0FDFA" if title == "Domain" else "white", title_size=20, body_size=15)
    f.arrow([(1152, 284), (1152, 352)], TEAL)
    f.label(1220, 324, "Phụ thuộc", TEAL, 14)
    # Clean Architecture: both outer layers depend inward on Domain.
    f.arrow([(1152, 544), (1152, 476)], TEAL)
    f.label(1220, 516, "Phụ thuộc", TEAL, 14)
    f.compact(960, 700, 384, 32, "core/ · network, di", "network", TEAL, 15, "#F0FDFA")
    return f


def cloud():
    f = Figure(1600, 1060)
    f.frame(300, 24, 1276, 924, "Oracle Cloud Infrastructure · ap-singapore-1 (Terraform IaC)",
            "#C74634", glyph="oci", title_x=320, title_y=59)
    f.frame(324, 88, 1228, 836, "Virtual Cloud Network (VCN · 10.0.0.0/16 · Subnet 10.0.1.0/24)",
            BLUE, glyph="network", title_x=344, title_y=121)
    f.frame(652, 152, 876, 260, "Instance Pool", AMBER, "#FFFBF3", "server")
    f.frame(632, 540, 896, 364, "Main VM (VM1 · Primary Node · 10.0.1.3)", BLUE, ICE, "server")
    f.node(40, 152, 220, 98, "Giảng viên & Cán bộ", ["Web React"], "users", title_size=15, body_size=15)
    f.node(40, 296, 220, 98, "Sinh viên", ["Mobile dDUT"], "users", TEAL, title_size=18, body_size=15)
    f.node(24, 490, 236, 128, "AWS Route 53 DNS", ["ctdt.oguri-lab.io.vn"], "network", AMBER, title_size=16, body_size=15)
    # DNS resolution is separate from the clients' direct HTTPS connection.
    f.arrow([(40, 201), (24, 201), (24, 466), (142, 466), (142, 490)], AMBER, dashed=True)
    f.arrow([(40, 345), (24, 345)], AMBER, dashed=True, head=False)
    f.junction(24, 345, AMBER)
    f.label(132, 454, "DNS query", AMBER, 13)
    f.arrow([(260, 201), (280, 201), (280, 450), (356, 450)], BLUE)
    f.arrow([(260, 345), (280, 345)], BLUE, head=False)
    f.junction(280, 345, BLUE)
    f.node(356, 414, 220, 216, "OCI Flexible\nLoad Balancer", ["ALB · 10–100 Mbps · TLS", "LEAST_CONNECTIONS", "/api/health"],
           "balance", BLUE, title_size=18, body_size=13, centered=True, body_color="#334155")
    # Paint the halo after the OCI/VCN boundaries so neither cuts the label.
    f.add(rect(282, 421, 56, 22, fill="white", stroke="none", radius=4))
    f.label(310, 438, "HTTPS", BLUE, 12)
    f.node(688, 216, 264, 140, "API VM 2", ["Caddy :8080 → NestJS :3000", "QUEUE_WORKERS_ENABLED=false"],
           "server", BLUE, title_size=20, body_size=13, body_color="#334155")
    f.add(icon("nestjs", 900, 232, 30, RED))
    f.node(976, 216, 248, 140, "API VM 3–4", ["Scale-out khi tải cao", "Caddy :8080 → NestJS :3000"],
           "server", GRAY, fill="#F8FAFC", dashed=True, title_size=19, body_size=14)
    f.node(1248, 216, 256, 168, "Autoscaling Policy", ["CPU > 70% → +1 VM", "CPU < 30% → -1 VM", "Min 1 · Max 3 VMs · Cooldown 300s"],
           "scale", AMBER, title_size=16, body_size=13.5, body_color="#334155")
    f.arrow([(576, 490), (620, 490), (620, 286), (688, 286)], AMBER)
    f.label(976, 184, "/api/* → 2 API VMs mặc định", AMBER, 14, "start")
    f.arrow([(1224, 286), (1248, 286)], AMBER, dashed=True, head=False)
    f.node(660, 650, 172, 120, "Caddy", [":443 & :8080", "React SPA · Proxy"], "lock", BLUE, title_size=19, body_size=14)
    f.node(876, 650, 188, 120, "API VM 1", ["NestJS · :3000", "Primary API"], "nestjs", RED, title_size=19, body_size=14)
    f.node(1140, 610, 164, 108, "PostgreSQL 18", [":5432 · 68 bảng", "+ Session"],
           "postgres", BLUE, title_size=13, body_size=13, body_color="#334155")
    f.node(1140, 750, 164, 100, "Redis 8", [":6379 · AOF"], "redis", RED, title_size=16, body_size=13)
    f.node(1360, 610, 144, 100, "NFS", ["/srv/ctdt/files", ":2049"], "folder", TEAL, title_size=17, body_size=12)
    f.node(1360, 750, 144, 108, "BullMQ", ["Worker", "Duy nhất 1 worker"], "worker", GREEN, title_size=15, body_size=12)
    f.arrow([(576, 610), (608, 610), (608, 710), (660, 710)], BLUE)
    f.label(356, 671, "/* (Web SPA) & /api/*", BLUE, 14, "start")
    f.arrow([(832, 710), (876, 710)], BLUE)
    f.arrow([(1064, 684), (1100, 684), (1100, 660), (1140, 660)], BLUE)
    f.arrow([(1064, 738), (1100, 738), (1100, 798), (1140, 798)], RED)
    f.arrow([(1222, 850), (1222, 876), (1432, 876), (1432, 858)], GREEN)
    f.label(1327, 868, "BullMQ", GREEN, 12)
    # Two disjoint corridors, routed above VM1 and down its right-hand gaps.
    f.arrow([(820, 356), (820, 462), (1328, 462), (1328, 798)], BLUE, head=False)
    f.arrow([(1328, 660), (1304, 660)], BLUE)
    f.arrow([(1328, 798), (1304, 798)], BLUE)
    f.junction(1328, 660, BLUE)
    f.label(1090, 491, "Private IP :5432 / :6379", BLUE, 14)
    f.arrow([(920, 356), (920, 438), (1432, 438), (1432, 610)], TEAL, dashed=True)
    f.label(1444, 491, "NFS :2049", TEAL, 12, "start")
    # Operational callout is diagram content, not a footer or report caption.
    f.add(rect(24, 972, 1552, 64, "#F0FDFA", TEAL, 10), icon("cloud", 44, 988, 32, TEAL),
          text(96, 999, "Chế độ Demo tiết kiệm: Thu gọn về 1 VM Always Free", 17, TEAL, 650),
          text(96, 1022, "A1 ARM · 2 OCPU · 12 GB RAM · 0đ/tháng — qua đổi bản ghi DNS & Terraform target.", 15, INK))
    return f


def cicd():
    f = Figure(1600, 650)
    f.frame(24, 24, 1552, 196, "GitHub Actions CI/CD", BLUE, "#F8FAFC", "github")
    f.frame(24, 284, 1552, 342, "Triển khai trên OCI VM & Kiểm soát sự cố", BLUE, ICE,
            "oci", title_x=360, title_y=322)
    for x, title, lines, glyph in [
        (60, "1. Git Push / PR", ["main"], "github"),
        (440, "2. paths-filter", ["BE / FE / TF"], "filter"),
        (820, "3. Build & Test", ["Type-check · Lint · Test"], "check"),
        (1200, "4. SSH Ship", ["git archive"], "ship"),
    ]:
        f.node(x, 88, 300, 104, title, lines, glyph, BLUE, title_size=19, body_size=16)
    for x in (360, 740, 1120):
        f.arrow([(x, 140), (x+80, 140)], BLUE)
    f.arrow([(1350, 192), (1350, 256), (180, 256), (180, 376)], BLUE)
    f.node(60, 376, 270, 126, "5. Build Image", ["Prisma Migrate"], "docker", BLUE, title_size=19, body_size=17)
    f.node(390, 376, 340, 126, "6. Swap Caddy & API", ["ci-pool.sh (bản scale-out)"], "sync", BLUE, title_size=19, body_size=17)
    f.node(790, 376, 240, 126, "7. Healthcheck", ["/api/health"], "health", BLUE, title_size=18, body_size=16)
    f.arrow([(330, 439), (390, 439)], BLUE)
    f.arrow([(730, 439), (790, 439)], BLUE)
    # Decision boundary has four explicit ports, with separate OK/FAIL branches.
    f.boxes.append(("Health decision", (1093, 407, 64, 64)))
    f.add('<path d="M1125 407 1157 439 1125 471 1093 439Z" fill="white" '
          'stroke="#0F4C81" stroke-width="1.8"/>', text(1125, 445, "?", 21, BLUE, 650, "middle"))
    f.arrow([(1030, 439), (1093, 439)], BLUE)
    f.node(1200, 352, 328, 92, "Re-bake Autoscale Image", ["Ảnh mới cho Instance Pool"],
           "check", GREEN, "#F0FDF4", title_size=17, body_size=14)
    f.node(1200, 494, 328, 92, "Auto-Rollback", ["Khôi phục bản trước · 3 releases"],
           "rollback", RED, "#FFF1F2", title_size=19, body_size=14)
    f.arrow([(1125, 407), (1125, 398), (1200, 398)], GREEN)
    f.label(1165, 385, "OK", GREEN, 14)
    f.arrow([(1125, 471), (1125, 540), (1200, 540)], RED)
    f.label(1165, 527, "FAIL", RED, 14)
    f.compact(60, 550, 900, 52, "Sao lưu tự động 02:00", "clock", TEAL, 17, "#F0FDFA")
    f.add(text(405, 582, "F-26 · pg_dump + files · 30 bộ · Cron độc lập", 15, TEAL))
    return f


BUILDERS = {
    "03-c4-context.svg": context,
    "04-c4-container.svg": containers,
    "05-module-architecture.svg": modules,
    "10a-cloud-scaleout-architecture.svg": cloud,
    "10b-cicd-pipeline.svg": cicd,
}


def main():
    # Build and validate every figure before replacing any output.
    outputs = {name: builder().svg() for name, builder in BUILDERS.items()}
    OUT.mkdir(exist_ok=True)
    for name, content in outputs.items():
        path = OUT / name
        path.write_text(content, encoding="utf-8", newline="\n")
        root = ET.parse(path).getroot()
        assert root.tag == NS + "svg" and root.attrib["viewBox"].startswith("0 0 ")
        print(f"Validated {name} ({root.attrib['viewBox']})")
    print("All 5 SVGs: valid XML; node clearance and connector crossings checked.")


if __name__ == "__main__":
    main()
