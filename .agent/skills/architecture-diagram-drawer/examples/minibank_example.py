"""
Minimal runnable example demonstrating C4 Context + UML Sequence generation with svg_kit.py.
Run:
  python examples/minibank_example.py ./tmp_svg
  node scripts/rasterize_svgs.mjs ./tmp_svg ./tmp_png --scale 2
"""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from svg_kit import Palette, svg_wrap, group_box, card, person_card, db_cylinder, poly_arrow, h_bus, build_sequence


def sample_context() -> str:
    parts = [
        person_card(40, 120, 210, 105, "Customer", ["Web Browser"]),
        group_box(310, 24, 620, 310, "Core Platform · Docker Network"),
        card(340, 68, 220, 78, "API Gateway", ["JWT Verify, Routing"], accent=Palette.DARK, badge="NestJS :3000", fill=Palette.DARK, dark=True),
        card(340, 210, 220, 86, "Order Service", ["Saga Orchestrator"], accent=Palette.BLUE, badge="NestJS :3001"),
        card(620, 210, 260, 86, "Payment Service", ["Provider & Resolve"], accent=Palette.BLUE, badge="NestJS :3002"),
        db_cylinder(975, 194, 155, 110, "order_db", ["orders", "status_history"]),
        poly_arrow([(250, 172), (290, 172), (290, 107), (340, 107)], "HTTPS /api"),
        h_bus(450, 146, 178, [450, 750], 210, label="REST + X-User-*"),
        poly_arrow([(560, 253), (620, 253)], "/internal", color=Palette.BLUE),
        poly_arrow([(560, 232), (590, 232), (590, 162), (948, 162), (948, 248), (975, 248)], color=Palette.TEAL),
    ]
    return svg_wrap(1160, 360, "\n".join(parts))


def sample_sequence() -> str:
    participants = [
        ("U", "Client", "Web App"),
        ("G", "API Gateway", ":3000"),
        ("O", "Order Svc", "Orchestrator"),
        ("P", "Payment Svc", ":3002"),
    ]
    steps = [
        {"t": "msg", "from": "U", "to": "G", "text": "POST /api/orders + Idempotency-Key"},
        {"t": "msg", "from": "G", "to": "O", "text": "Forward with X-User-Id"},
        {"t": "self", "at": "O", "text": "INSERT order PENDING"},
        {"t": "msg", "from": "O", "to": "P", "text": "POST /internal/charge"},
        {"t": "band_start", "label": "ALT · Payment Declined", "bg": "#FEF2F2", "border": Palette.RED},
        {"t": "msg", "from": "P", "to": "O", "text": "422 DECLINED", "dashed": True, "color": Palette.RED},
        {"t": "self", "at": "O", "text": "Compensate & mark FAILED", "color": Palette.RED},
        {"t": "band_end"},
        {"t": "msg", "from": "O", "to": "U", "text": "201 status = FAILED", "dashed": True},
    ]
    return build_sequence(participants, steps, width=1020)


if __name__ == "__main__":
    out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "tmp_svg"
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "sample_context.svg").write_text(sample_context(), encoding="utf-8")
    (out_dir / "sample_sequence.svg").write_text(sample_sequence(), encoding="utf-8")
    print("Wrote sample SVGs to", out_dir)
