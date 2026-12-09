"""
Reusable zero-dependency orthogonal SVG diagram kit for clean technical architecture diagrams:
C4 Context, Container, Component, Deployment, UML Sequence, State Machine, and Database ERD.
"""

from __future__ import annotations
import html

FONT = "Segoe UI, Inter, Arial, sans-serif"
MONO = "Consolas, 'Cascadia Mono', monospace"


class Palette:
    INK = "#0F172A"       # primary text
    SUB = "#475569"       # secondary text
    LINE = "#334155"      # default connector stroke
    BORDER = "#CBD5E1"    # light border
    GROUP_BG = "#F8FAFC"  # boundary background
    WHITE = "#FFFFFF"

    # Muted functional accents (thin left/top strip only, white card body)
    DARK = "#1E293B"      # Person / Gateway / Browser
    BLUE = "#1D4ED8"      # Core service / component
    TEAL = "#0F766E"      # Database / persistence
    AMBER = "#B45309"     # Message broker / async event
    GRAY = "#64748B"      # External / utility
    RED = "#B91C1C"       # Compensation / error / recovery


def esc(text: str) -> str:
    return html.escape(str(text), quote=True)


def svg_wrap(w: int, h: int, body: str) -> str:
    markers = [
        ("arr", Palette.LINE),
        ("arr-blue", Palette.BLUE),
        ("arr-teal", Palette.TEAL),
        ("arr-amber", Palette.AMBER),
        ("arr-red", Palette.RED),
        ("arr-gray", Palette.GRAY),
    ]
    marker_defs = "\n".join(
        f'    <marker id="{mid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
        f'<path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="{col}"/></marker>'
        for mid, col in markers
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">\n'
        f"  <defs>\n{marker_defs}\n  </defs>\n"
        f'  <rect x="0" y="0" width="{w}" height="{h}" fill="{Palette.WHITE}"/>\n'
        f"{body}\n</svg>\n"
    )


def _marker_for(color: str) -> str:
    mapping = {
        Palette.BLUE: "arr-blue",
        Palette.TEAL: "arr-teal",
        Palette.AMBER: "arr-amber",
        Palette.RED: "arr-red",
        Palette.GRAY: "arr-gray",
    }
    return mapping.get(color, "arr")


def group_box(
    x: float,
    y: float,
    w: float,
    h: float,
    label: str,
    *,
    dashed: bool = True,
    fill: str = Palette.GROUP_BG,
    stroke: str = "#94A3B8",
    label_color: str = Palette.SUB,
    label_pos: str = "top",
) -> str:
    dash = 'stroke-dasharray="6,4"' if dashed else ""
    ly = (y + 22) if label_pos == "top" else (y + h - 10)
    return (
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" stroke="{stroke}" stroke-width="1.3" {dash}/>\n'
        f'<text x="{x+14}" y="{ly}" font-family="{FONT}" font-size="12.5" font-weight="700" fill="{label_color}">{esc(label)}</text>'
    )


def card(
    x: float,
    y: float,
    w: float,
    h: float,
    title: str,
    lines: tuple[str, ...] | list[str] = (),
    *,
    accent: str = Palette.BLUE,
    badge: str | None = None,
    fill: str = Palette.WHITE,
    dark: bool = False,
) -> str:
    text_col = Palette.WHITE if dark else Palette.INK
    sub_col = "#CBD5E1" if dark else Palette.SUB
    stroke_col = accent if dark else "#94A3B8"
    out = [
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" stroke="{stroke_col}" stroke-width="1.3"/>'
    ]
    if not dark:
        out.append(f'<rect x="{x}" y="{y}" width="5" height="{h}" rx="2" fill="{accent}"/>')
    total_lines = 1 + (1 if badge else 0) + len(lines)
    lh = 17
    start_y = y + (h - (total_lines * lh)) / 2 + 13
    cx = x + w / 2 + (2 if not dark else 0)
    out.append(
        f'<text x="{cx}" y="{start_y}" text-anchor="middle" font-family="{FONT}" font-size="13.5" font-weight="700" fill="{text_col}">{esc(title)}</text>'
    )
    cy = start_y + 16
    if badge:
        bcol = "#93C5FD" if dark else accent
        out.append(
            f'<text x="{cx}" y="{cy}" text-anchor="middle" font-family="{FONT}" font-size="11" font-weight="600" fill="{bcol}">{esc(badge)}</text>'
        )
        cy += 16
    for ln in lines:
        out.append(
            f'<text x="{cx}" y="{cy}" text-anchor="middle" font-family="{FONT}" font-size="11.5" fill="{sub_col}">{esc(ln)}</text>'
        )
        cy += 15.5
    return "\n".join(out)


def person_card(
    x: float, y: float, w: float, h: float, title: str, lines: tuple[str, ...] | list[str] = ()
) -> str:
    cx = x + w / 2
    out = [
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{Palette.DARK}" stroke="{Palette.DARK}" stroke-width="1.3"/>',
        f'<circle cx="{cx}" cy="{y+20}" r="7" fill="none" stroke="{Palette.WHITE}" stroke-width="1.6"/>',
        f'<path d="M {cx-11} {y+37} Q {cx} {y+27} {cx+11} {y+37}" fill="none" stroke="{Palette.WHITE}" stroke-width="1.6"/>',
        f'<text x="{cx}" y="{y+55}" text-anchor="middle" font-family="{FONT}" font-size="13" font-weight="700" fill="{Palette.WHITE}">{esc(title)}</text>',
    ]
    cy = y + 72
    for ln in lines:
        out.append(
            f'<text x="{cx}" y="{cy}" text-anchor="middle" font-family="{FONT}" font-size="11" fill="#CBD5E1">{esc(ln)}</text>'
        )
        cy += 15
    return "\n".join(out)


def db_cylinder(
    x: float,
    y: float,
    w: float,
    h: float,
    title: str,
    lines: tuple[str, ...] | list[str] = (),
    *,
    accent: str = Palette.TEAL,
) -> str:
    ry = 9
    out = [
        f'<path d="M {x} {y+ry} L {x} {y+h-ry} A {w/2} {ry} 0 0 0 {x+w} {y+h-ry} L {x+w} {y+ry} Z" fill="{Palette.WHITE}" stroke="{accent}" stroke-width="1.5"/>',
        f'<ellipse cx="{x+w/2}" cy="{y+ry}" rx="{w/2}" ry="{ry}" fill="#F0FDFA" stroke="{accent}" stroke-width="1.5"/>',
    ]
    cx = x + w / 2
    cy = y + ry * 2 + 16
    out.append(
        f'<text x="{cx}" y="{cy}" text-anchor="middle" font-family="{FONT}" font-size="12.5" font-weight="700" fill="{Palette.INK}">{esc(title)}</text>'
    )
    cy += 15
    for ln in lines:
        out.append(
            f'<text x="{cx}" y="{cy}" text-anchor="middle" font-family="{FONT}" font-size="10.8" fill="{Palette.SUB}">{esc(ln)}</text>'
        )
        cy += 14
    return "\n".join(out)


def poly_arrow(
    pts: list[tuple[float, float]],
    label: str | None = None,
    lx: float | None = None,
    ly: float | None = None,
    *,
    dashed: bool = False,
    color: str = Palette.LINE,
) -> str:
    d = "M " + " L ".join(f"{px} {py}" for px, py in pts)
    dash = 'stroke-dasharray="5,4"' if dashed else ""
    mk = _marker_for(color)
    out = [f'<path d="{d}" fill="none" stroke="{color}" stroke-width="1.4" {dash} marker-end="url(#{mk})"/>']
    if label:
        if lx is None or ly is None:
            mid = pts[len(pts) // 2 - 1]
            nxt = pts[len(pts) // 2]
            lx = (mid[0] + nxt[0]) / 2
            ly = (mid[1] + nxt[1]) / 2 - 5
        lines = label.split("\n")
        max_c = max(len(l) for l in lines)
        bw = max_c * 6.4 + 12
        bh = len(lines) * 14 + 6
        out.append(f'<rect x="{lx - bw/2}" y="{ly - bh/2}" width="{bw}" height="{bh}" rx="3" fill="{Palette.WHITE}" opacity="0.96"/>')
        ty = ly - (len(lines) - 1) * 7 + 4
        for l in lines:
            out.append(f'<text x="{lx}" y="{ty}" text-anchor="middle" font-family="{FONT}" font-size="11" fill="{Palette.SUB}">{esc(l)}</text>')
            ty += 14
    return "\n".join(out)


def h_bus(
    src_x: float,
    src_y: float,
    bus_y: float,
    target_xs: list[float],
    target_y: float,
    *,
    label: str | None = None,
    color: str = Palette.LINE,
    bg: str = Palette.GROUP_BG,
) -> str:
    """Clean top-down horizontal bus distributing from one source to multiple target columns."""
    lo, hi = min(target_xs), max(target_xs)
    out = [
        f'<line x1="{src_x}" y1="{src_y}" x2="{src_x}" y2="{bus_y}" stroke="{color}" stroke-width="1.4"/>',
        f'<line x1="{lo}" y1="{bus_y}" x2="{hi}" y2="{bus_y}" stroke="{color}" stroke-width="1.4"/>',
    ]
    for tx in target_xs:
        out.append(poly_arrow([(tx, bus_y), (tx, target_y)], color=color))
    if label:
        bw = len(label) * 6.4 + 18
        mid = (lo + hi) / 2
        out.append(f'<rect x="{mid - bw/2}" y="{bus_y - 11}" width="{bw}" height="21" rx="4" fill="{bg}"/>')
        out.append(f'<text x="{mid}" y="{bus_y + 3}" text-anchor="middle" font-family="{FONT}" font-size="11" font-weight="600" fill="{Palette.SUB}">{esc(label)}</text>')
    return "\n".join(out)


def v_bus(
    src_x: float,
    src_y: float,
    bus_x: float,
    target_ys: list[float],
    target_x: float,
    *,
    color: str = Palette.LINE,
    dashed: bool = False,
) -> str:
    """Clean left-to-right vertical bus distributing from one source to stacked targets."""
    lo, hi = min(min(target_ys), src_y), max(max(target_ys), src_y)
    dash = 'stroke-dasharray="5,4"' if dashed else ""
    out = [
        f'<line x1="{src_x}" y1="{src_y}" x2="{bus_x}" y2="{src_y}" stroke="{color}" stroke-width="1.4" {dash}/>',
        f'<line x1="{bus_x}" y1="{lo}" x2="{bus_x}" y2="{hi}" stroke="{color}" stroke-width="1.4" {dash}/>',
    ]
    for ty in target_ys:
        out.append(poly_arrow([(bus_x, ty), (target_x, ty)], color=color, dashed=dashed))
    return "\n".join(out)


def state_box(
    x: float, y: float, w: float, h: float, text: str, *, accent: str = Palette.BLUE, fill: str = Palette.WHITE
) -> str:
    return (
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="18" fill="{fill}" stroke="{accent}" stroke-width="1.6"/>\n'
        f'<text x="{x+w/2}" y="{y+h/2+5}" text-anchor="middle" font-family="{FONT}" font-size="12.5" font-weight="700" fill="{Palette.INK}">{esc(text)}</text>'
    )


def table_card(x: float, y: float, w: float, title: str, cols: list[str]) -> tuple[str, int]:
    """Compact database table box for Database-per-Service ERD layouts. Returns (svg_fragment, height)."""
    ch = 26 + len(cols) * 16 + 8
    out = [
        f'<rect x="{x}" y="{y}" width="{w}" height="{ch}" rx="5" fill="{Palette.WHITE}" stroke="#94A3B8" stroke-width="1.2"/>',
        f'<rect x="{x}" y="{y}" width="{w}" height="24" rx="5" fill="#F1F5F9"/>',
        f'<line x1="{x}" y1="{y+24}" x2="{x+w}" y2="{y+24}" stroke="{Palette.BORDER}" stroke-width="1"/>',
        f'<text x="{x+10}" y="{y+16}" font-family="{FONT}" font-size="12" font-weight="700" fill="{Palette.INK}">{esc(title)}</text>',
    ]
    cy = y + 40
    for c in cols:
        out.append(f'<text x="{x+10}" y="{cy}" font-family="{MONO}" font-size="10.5" fill="{Palette.SUB}">{esc(c)}</text>')
        cy += 16
    return "\n".join(out), ch


def build_sequence(
    participants: list[tuple[str, str, str]],
    steps: list[dict],
    width: int = 1200,
    dark_ids: tuple[str, ...] = (),
) -> str:
    """
    Build a crisp UML Sequence Diagram SVG.
    participants: [(id, label, sublabel), ...]
    steps: list of dicts with key 't' in {'msg', 'self', 'note', 'band_start', 'band_else', 'band_end'}
    """
    n = len(participants)
    margin_x = 95
    span = (width - 2 * margin_x) / max(1, n - 1)
    xs = {p[0]: margin_x + i * span for i, p in enumerate(participants)}
    if not dark_ids and n >= 2:
        dark_ids = (participants[0][0], participants[1][0])

    top_y, box_h = 24, 48
    cur_y = top_y + box_h + 28
    rendered, bands_stack, band_rects = [], [], []
    step_num = 0

    for st in steps:
        kind = st["t"]
        if kind == "band_start":
            bands_stack.append({
                "y0": cur_y - 10,
                "label": st["label"],
                "bg": st.get("bg", "#F8FAFC"),
                "border": st.get("border", "#64748B"),
                "elses": [],
            })
            cur_y += 28
        elif kind == "band_else":
            if bands_stack:
                bands_stack[-1]["elses"].append((cur_y - 8, st["label"]))
            cur_y += 26
        elif kind == "band_end":
            if bands_stack:
                b = bands_stack.pop()
                b["y1"] = cur_y - 2
                band_rects.append(b)
            cur_y += 16
        elif kind == "note":
            cx = (xs[st["from"]] + xs[st["to"]]) / 2
            nw = max(abs(xs[st["to"]] - xs[st["from"]]) + 120, len(st["text"]) * 6.6 + 34)
            nw = min(nw, width - 64)
            x1 = max(32, min(cx - nw / 2, width - 32 - nw))
            rendered.append(
                f'<rect x="{x1}" y="{cur_y-14}" width="{nw}" height="28" rx="4" fill="{st.get("bg","#F1F5F9")}" stroke="{st.get("border","#94A3B8")}" stroke-width="1"/>'
                f'<text x="{x1 + nw/2}" y="{cur_y+4}" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="600" fill="{Palette.INK}">{esc(st["text"])}</text>'
            )
            cur_y += 38
        elif kind == "self":
            step_num += 1
            x = xs[st["at"]]
            col = st.get("color", Palette.LINE)
            mk = _marker_for(col)
            tw = len(st["text"]) * 6.3 + 14
            if x + 46 + tw > width - 20:
                tx_box = x - 34 - tw
                tx_txt = tx_box + 7
                loop_w = 32
            else:
                tx_box = x + 40
                tx_txt = x + 46
                loop_w = 34
            rendered.append(
                f'<path d="M {x} {cur_y} L {x+loop_w} {cur_y} L {x+loop_w} {cur_y+20} L {x+2} {cur_y+20}" fill="none" stroke="{col}" stroke-width="1.35" marker-end="url(#{mk})"/>'
                f'<circle cx="{x-14}" cy="{cur_y+8}" r="9" fill="{col}"/>'
                f'<text x="{x-14}" y="{cur_y+12}" text-anchor="middle" font-family="{FONT}" font-size="10" font-weight="700" fill="{Palette.WHITE}">{step_num}</text>'
                f'<rect x="{tx_box}" y="{cur_y-2}" width="{tw}" height="21" rx="3" fill="{Palette.WHITE}" opacity="0.96"/>'
                f'<text x="{tx_txt}" y="{cur_y+12}" font-family="{FONT}" font-size="11.5" fill="{Palette.INK}">{esc(st["text"])}</text>'
            )
            cur_y += 46
        elif kind == "msg":
            step_num += 1
            x1, x2 = xs[st["from"]], xs[st["to"]]
            col = st.get("color", Palette.LINE)
            dash = 'stroke-dasharray="5,4"' if st.get("dashed") else ""
            mk = _marker_for(col)
            mid = (x1 + x2) / 2
            lbl = f'{step_num}. {st["text"]}'
            bw = len(lbl) * 6.3 + 16
            rendered.append(
                f'<line x1="{x1}" y1="{cur_y}" x2="{x2}" y2="{cur_y}" stroke="{col}" stroke-width="1.4" {dash} marker-end="url(#{mk})"/>'
                f'<rect x="{mid - bw/2}" y="{cur_y - 21}" width="{bw}" height="18" rx="3" fill="{Palette.WHITE}" opacity="0.96"/>'
                f'<text x="{mid}" y="{cur_y - 8}" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="{"600" if col==Palette.RED else "500"}" fill="{col if col!=Palette.LINE else Palette.INK}">{esc(lbl)}</text>'
            )
            cur_y += 38

    bottom_y = cur_y + 12
    total_h = bottom_y + 24

    out = []
    for b in band_rects:
        bx, bw = 28, width - 56
        out.append(f'<rect x="{bx}" y="{b["y0"]}" width="{bw}" height="{b["y1"]-b["y0"]}" rx="6" fill="{b["bg"]}" stroke="{b["border"]}" stroke-width="1.2" stroke-dasharray="5,3"/>')

    for pid, lbl, sub in participants:
        x = xs[pid]
        out.append(f'<line x1="{x}" y1="{top_y+box_h}" x2="{x}" y2="{bottom_y}" stroke="{Palette.BORDER}" stroke-width="1.4" stroke-dasharray="4,4"/>')
        bw = 152
        is_dark = pid in dark_ids
        out.append(f'<rect x="{x-bw/2}" y="{top_y}" width="{bw}" height="{box_h}" rx="6" fill="{Palette.DARK if is_dark else Palette.WHITE}" stroke="{Palette.DARK}" stroke-width="1.4"/>')
        tc = Palette.WHITE if is_dark else Palette.INK
        sc = "#CBD5E1" if is_dark else Palette.SUB
        if sub:
            out.append(f'<text x="{x}" y="{top_y+21}" text-anchor="middle" font-family="{FONT}" font-size="12.5" font-weight="700" fill="{tc}">{esc(lbl)}</text>')
            out.append(f'<text x="{x}" y="{top_y+37}" text-anchor="middle" font-family="{FONT}" font-size="10.5" fill="{sc}">{esc(sub)}</text>')
        else:
            out.append(f'<text x="{x}" y="{top_y+29}" text-anchor="middle" font-family="{FONT}" font-size="12.5" font-weight="700" fill="{tc}">{esc(lbl)}</text>')

    for b in band_rects:
        bx, bw = 28, width - 56
        lbl_w = len(b["label"]) * 6.8 + 18
        out.append(f'<rect x="{bx}" y="{b["y0"]}" width="{lbl_w}" height="21" rx="4" fill="{b["border"]}"/>')
        out.append(f'<text x="{bx+9}" y="{b["y0"]+14.5}" font-family="{FONT}" font-size="11" font-weight="700" fill="{Palette.WHITE}">{esc(b["label"])}</text>')
        for ey, elbl in b["elses"]:
            out.append(f'<line x1="{bx}" y1="{ey}" x2="{bx+bw}" y2="{ey}" stroke="{b["border"]}" stroke-width="1.1" stroke-dasharray="5,3"/>')
            ew = len(elbl) * 6.5 + 16
            out.append(f'<rect x="{bx+6}" y="{ey+3}" width="{ew}" height="17" rx="3" fill="{b["bg"]}"/>')
            out.append(f'<text x="{bx+10}" y="{ey+15}" font-family="{FONT}" font-size="11" font-weight="700" fill="{Palette.SUB}">{esc(elbl)}</text>')

    out.extend(rendered)
    return svg_wrap(width, total_h, "\n".join(out))
