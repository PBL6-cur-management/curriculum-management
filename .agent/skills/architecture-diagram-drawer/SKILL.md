---
name: architecture-diagram-drawer
description: >-
  Generate clean, publication-grade software architecture and UML diagrams (C4 Context, Container,
  Component, Deployment, Sequence, State Machine, Database-per-Service ERD) using deterministic
  orthogonal-grid SVG vector layouts and 2x headless browser rasterization. Use whenever asked to
  draw system architecture diagrams, C4 models, sequence diagrams, deployment topologies, or ERD
  diagrams without Mermaid auto-layout crossings or default AI-slop color palettes.
---

# Architecture Diagram Drawer (Orthogonal Vector SVG Kit)

Produces crisp, textbook-grade technical architecture diagrams by laying out elements on explicit
orthogonal grids in pure SVG (`scripts/svg_kit.py`) and rasterizing them to high-DPI PNGs via
headless Edge/Chrome (`scripts/rasterize_svgs.mjs`) with zero third-party npm or pip dependencies.

## Why Use This Instead of Auto-Routed Flowcharts

- **Zero overlapping or crossing arrows:** Components sit in explicit columns/tiers and connect via
  shared orthogonal buses separated by 12–16 px lanes.
- **Restrained technical palette:** Pure white canvas, crisp slate strokes (`#94A3B8`/`#334155`),
  dark ink text (`#0F172A`), and a thin 5 px left accent strip per role — never yellow/purple/neon
  default fills.
- **Unicode & print sharpness:** Native OS UI fonts (`Segoe UI, Inter, Arial`) rendered at `2x`
  device scale factor and tightly cropped to the exact SVG bounding box.

## Design Rules (Mandatory)

1. **Grid First:** Group nodes into clear left-to-right columns (for C4 Component & Deployment) or
   top-to-bottom tiers (for C4 Context & Container). Never scatter boxes arbitrarily.
2. **Orthogonal Routing Only:** Use `poly_arrow`, `h_bus`, and `v_bus` from `scripts/svg_kit.py`.
   When two distinct bus flows run parallel (e.g., API Composition vs. Proxy routing), offset their
   bus x-coordinates by at least `14–16 px` and distinguish them by color (`BLUE` vs. `INK`).
3. **Zero Label Collisions:**
   - Place boundary labels at the bottom (`label_pos="bottom"`) whenever vertical arrows enter the
     group from above (e.g., PostgreSQL database tiers).
   - Always route actor arrows below the outer system boundary title (`y >= group_y + 34`).
   - Every arrow label gets an opaque white backing pill (`opacity="0.96"`).
4. **Restrained Color Roles (`Palette`):**
   - `DARK (#1E293B)`: Actors (`person_card`), API Gateway, Web Browser
   - `BLUE (#1D4ED8)`: Core Services and internal Components
   - `TEAL (#0F766E)`: Databases (`db_cylinder`) and persistence layers
   - `AMBER (#B45309)`: Message Brokers (RabbitMQ/Kafka) and async event paths (dashed)
   - `RED (#B91C1C)`: Compensation, rollback, scheduler recovery, or failure branches only
   - `GRAY (#64748B)`: External systems or health/utility endpoints
5. **Visual Self-Audit:** After rasterizing to PNG, inspect at least the densest diagrams (Container,
   most complex Component, and longest Sequence) as images to verify zero clipped text and zero
   overlapping arrows before delivering.

## Workflow

### Step 1 — Write a Diagram Builder Script

Import the reusable primitives from [`scripts/svg_kit.py`](./scripts/svg_kit.py) (see
[`examples/minibank_example.py`](./examples/minibank_example.py) for a complete runnable reference):

```python
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent / "scripts"))

from svg_kit import (
    Palette, svg_wrap, group_box, card, person_card, db_cylinder,
    poly_arrow, h_bus, v_bus, build_sequence, state_box, table_card
)
```

Available diagram builders & primitives:
- **C4 Context / Container / Component / Deployment:** `group_box`, `person_card`, `card`,
  `db_cylinder`, `poly_arrow`, `h_bus`, `v_bus`.
- **UML Sequence Diagrams:** `build_sequence(participants, steps, width=1200)` supporting `msg`,
  `self` (auto-flips label to the left if near the right margin), `note` (auto-sized box width),
  and `band_start` / `band_else` / `band_end` (`ALT`, `LOOP`, `PAR`, `OPT`, `COMPENSATION` frames
  drawn cleanly over lifelines).
- **State Machines:** `state_box` + `poly_arrow`.
- **Database-per-Service ERDs:** Multi-column `group_box` + stacked `table_card` blocks + bottom
  reference banner (avoiding spaghetti cross-DB arrows).

### Step 2 — Generate SVGs & Rasterize to 2x PNG

```powershell
python build_my_diagrams.py
node scripts/rasterize_svgs.mjs ./out_svgs ./out_pngs --scale 2
```

Requirements:
- Python 3.10+ (stdlib only)
- Node.js 22+ (built-in `WebSocket` & `fetch`, zero `npm install`)
- Microsoft Edge or Google Chrome installed locally (auto-detected, or override via `DIAGRAM_BROWSER`)

### Step 3 — Verify Output

1. Confirm exit code `0` and check the printed `(width x height @2x)` for every `.png`.
2. Open complex PNGs visually to confirm:
   - No arrow line passes through text or card bodies.
   - No sequence `self`-call or `note` overflows the right edge.
   - Aspect ratio fits cleanly on an A4 page (`width/height` balanced; avoid ultra-tall narrow images).
