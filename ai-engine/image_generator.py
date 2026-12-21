"""
100% Local Procedural SVG & Binary PNG Image Generator for Playard Game AI 1.1.
Runs directly on Raspberry Pi 3B (`s.2`) using only Python standard library (`zlib`, `struct`, `math`, `base64`, `secrets`):
- Plotted mathematical function graphs (`y = x^2`, `sin(x)`, etc.) as crisp SVG
- Procedural space, landscape, aurora, synthwave city & Playard emblem SVGs
- Native binary PNG rasterizer for pixel-art sprites, glowing plasma & Mandelbrot/Julia fractals
"""
import base64
import math
import os
import re
import secrets
import struct
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib
from typing import Any, Callable, Dict, List, Optional, Tuple

from language_nlu import normalize_text, stem_word, words_match_intent

_RNG = secrets.SystemRandom()

_IMAGE_TRIGGERS = (
    "joonista", "genereeri pilt", "loo pilt", "tee pilt", "valmista pilt",
    "näita pilt", "pildi loomine", "pikselpilt", "pikselikunst", "graafik",
    "fraktaal", "mandelbrot", "draw", "generate image", "generate an image",
    "create image", "create an image", "make an image", "make a picture",
    "pixel art", "plot ", "sketch ", "paint ", "illustrate",
)

_LOGO_TRIGGERS = (
    "tee logo", "loo logo", "genereeri logo", "joonista logo", "playard logo",
    "tee banner", "loo banner", "create logo", "draw logo", "generate logo",
)

_COLOR_THEMES: Dict[str, Tuple[str, str, str, Tuple[int, int, int]]] = {
    "punane": ("#450a0a", "#ef4444", "#fca5a5", (239, 68, 68)),
    "red": ("#450a0a", "#ef4444", "#fca5a5", (239, 68, 68)),
    "sinine": ("#082f49", "#0ea5e9", "#7dd3fc", (14, 165, 233)),
    "blue": ("#082f49", "#0ea5e9", "#7dd3fc", (14, 165, 233)),
    "roheline": ("#052e16", "#22c55e", "#86efac", (34, 197, 94)),
    "green": ("#052e16", "#22c55e", "#86efac", (34, 197, 94)),
    "lilla": ("#2e1065", "#a855f7", "#e9d5ff", (168, 85, 247)),
    "purple": ("#2e1065", "#a855f7", "#e9d5ff", (168, 85, 247)),
    "kuldne": ("#451a03", "#f59e0b", "#fde68a", (245, 158, 11)),
    "gold": ("#451a03", "#f59e0b", "#fde68a", (245, 158, 11)),
    "roosa": ("#500724", "#ec4899", "#fbcfe8", (236, 72, 153)),
    "pink": ("#500724", "#ec4899", "#fbcfe8", (236, 72, 153)),
    "oranz": ("#431407", "#f97316", "#fdba74", (249, 115, 22)),
    "orange": ("#431407", "#f97316", "#fdba74", (249, 115, 22)),
    "laava": ("#450a0a", "#f97316", "#fde047", (249, 115, 22)),
    "lava": ("#450a0a", "#f97316", "#fde047", (249, 115, 22)),
}

_DEFAULT_THEMES: List[Tuple[str, str, str, Tuple[int, int, int]]] = [
    ("#091128", "#38bdf8", "#c084fc", (56, 189, 248)),
    ("#140d2b", "#a855f7", "#38bdf8", (168, 85, 247)),
    ("#071c22", "#14b8a6", "#facc15", (20, 184, 166)),
    ("#1e1024", "#f43f5e", "#fb923c", (244, 63, 94)),
    ("#0f172a", "#22d3ee", "#818cf8", (34, 211, 238)),
]


def _pick_theme(low: str) -> Tuple[str, str, str, Tuple[int, int, int]]:
    for key, val in _COLOR_THEMES.items():
        if re.search(rf"\b{re.escape(key)}\w*", low):
            return val
    return _RNG.choice(_DEFAULT_THEMES)


def _xml_esc(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def _wrap_svg_data_uri(width: int, height: int, inner: str) -> str:
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}">{inner}</svg>'
    )
    b64 = base64.b64encode(svg.encode("utf-8")).decode("ascii")
    return f"data:image/svg+xml;base64,{b64}"


def _png_chunk(tag: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", crc)


def _encode_png_rgb(width: int, height: int, scanlines: List[bytes]) -> str:
    """Encode packed 24-bit RGB scanlines (`width*3` bytes each) into a base64 PNG data URI."""
    raw = b"".join(b"\x00" + row for row in scanlines)
    ihdr = struct.pack("!IIBBBBB", width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(raw, level=6)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + _png_chunk(b"IHDR", ihdr)
        + _png_chunk(b"IDAT", idat)
        + _png_chunk(b"IEND", b"")
    )
    b64 = base64.b64encode(png_bytes).decode("ascii")
    return f"data:image/png;base64,{b64}"


# ---------------------------------------------------------------------------
# 1. Plotted Math Function Graph (SVG)
# ---------------------------------------------------------------------------

def _safe_eval_func(expr_raw: str) -> Optional[Tuple[str, Callable[[float], float]]]:
    expr = expr_raw.strip().lower().replace("−", "-").replace("×", "*").replace(",", ".")
    expr = re.sub(r"^(?:y|f\(x\)|g\(x\))\s*=\s*", "", expr).strip()
    if not expr or "x" not in expr:
        return None
    # Insert implicit multiplication (e.g. 2x -> 2*x, x(x+1) -> x*(x+1))
    py_expr = expr.replace("^", "**")
    py_expr = re.sub(r"(\d)(x|sin|cos|tan|sqrt|abs|log|exp)", r"\1*\2", py_expr)
    py_expr = re.sub(r"\)(x|\d|\()", r")*\1", py_expr)

    env: Dict[str, Any] = {
        "sin": math.sin,
        "cos": math.cos,
        "tan": math.tan,
        "sqrt": lambda v: math.sqrt(v) if v >= 0 else float("nan"),
        "abs": abs,
        "log": lambda v: math.log(v) if v > 0 else float("nan"),
        "exp": lambda v: math.exp(min(30.0, max(-30.0, v))),
        "pi": math.pi,
        "e": math.e,
    }
    try:
        code = compile(py_expr, "<plot>", "eval")
        for name in code.co_names:
            if name != "x" and name not in env:
                return None

        def _fn(xv: float) -> float:
            local = dict(env)
            local["x"] = xv
            return float(eval(code, {"__builtins__": {}}, local))

        _ = _fn(1.0)
        return expr, _fn
    except Exception:
        return None


def _render_math_graph_svg(expr_label: str, fn: Callable[[float], float], theme: Tuple[str, str, str, Tuple[int, int, int]]) -> str:
    W, H = 640, 400
    bg0, accent1, accent2, _ = theme
    x_min, x_max = -8.0, 8.0
    xs = [x_min + (x_max - x_min) * i / 160.0 for i in range(161)]
    ys: List[Optional[float]] = []
    for xv in xs:
        try:
            yv = fn(xv)
            ys.append(yv if math.isfinite(yv) and abs(yv) <= 100.0 else None)
        except Exception:
            ys.append(None)

    valid_ys = [y for y in ys if y is not None] or [-4.0, 4.0]
    y_lo, y_hi = min(valid_ys), max(valid_ys)
    if abs(y_hi - y_lo) < 1e-6:
        y_lo, y_hi = y_lo - 4.0, y_hi + 4.0
    pad = (y_hi - y_lo) * 0.16
    y_min = min(-1.5, y_lo - pad)
    y_max = max(1.5, y_hi + pad)

    ml, mr, mt, mb = 56, 26, 46, 42
    pw, ph = W - ml - mr, H - mt - mb

    def map_x(xv: float) -> float:
        return ml + (xv - x_min) / (x_max - x_min) * pw

    def map_y(yv: float) -> float:
        return mt + ph - (yv - y_min) / (y_max - y_min) * ph

    elems: List[str] = [
        f'<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0%" stop-color="#060b19"/><stop offset="100%" stop-color="{bg0}"/></linearGradient>'
        f'<linearGradient id="curve" x1="0" y1="0" x2="1" y2="0">'
        f'<stop offset="0%" stop-color="{accent1}"/><stop offset="100%" stop-color="{accent2}"/></linearGradient></defs>',
        f'<rect width="{W}" height="{H}" rx="18" fill="url(#bg)"/>',
    ]

    # Grid lines
    for gx in range(-8, 9, 2):
        px = map_x(float(gx))
        elems.append(f'<line x1="{px:.1f}" y1="{mt}" x2="{px:.1f}" y2="{mt + ph}" stroke="rgba(148,163,184,0.14)" stroke-width="1"/>')
        elems.append(f'<text x="{px:.1f}" y="{mt + ph + 18}" fill="#94a3b8" font-size="11" font-family="monospace" text-anchor="middle">{gx}</text>')

    y_step = max(1.0, round((y_max - y_min) / 6.0, 1))
    cur_y = math.ceil(y_min / y_step) * y_step
    while cur_y <= y_max + 1e-6:
        py = map_y(cur_y)
        if mt <= py <= mt + ph:
            lbl = str(int(cur_y)) if abs(cur_y - round(cur_y)) < 0.05 else f"{cur_y:.1f}"
            elems.append(f'<line x1="{ml}" y1="{py:.1f}" x2="{ml + pw}" y2="{py:.1f}" stroke="rgba(148,163,184,0.14)" stroke-width="1"/>')
            elems.append(f'<text x="{ml - 8}" y="{py + 4:.1f}" fill="#94a3b8" font-size="11" font-family="monospace" text-anchor="end">{lbl}</text>')
        cur_y += y_step

    # Main axes (x=0, y=0)
    if x_min <= 0 <= x_max:
        x0 = map_x(0.0)
        elems.append(f'<line x1="{x0:.1f}" y1="{mt}" x2="{x0:.1f}" y2="{mt + ph}" stroke="rgba(226,232,240,0.45)" stroke-width="1.5"/>')
    if y_min <= 0 <= y_max:
        y0 = map_y(0.0)
        elems.append(f'<line x1="{ml}" y1="{y0:.1f}" x2="{ml + pw}" y2="{y0:.1f}" stroke="rgba(226,232,240,0.45)" stroke-width="1.5"/>')

    # Path segments
    segments: List[str] = []
    cur_pts: List[str] = []
    for xv, yv in zip(xs, ys):
        if yv is None:
            if len(cur_pts) >= 2:
                segments.append("M" + " L".join(cur_pts))
            cur_pts = []
        else:
            cur_pts.append(f"{map_x(xv):.1f},{map_y(yv):.1f}")
    if len(cur_pts) >= 2:
        segments.append("M" + " L".join(cur_pts))

    d_path = " ".join(segments)
    elems.append(f'<path d="{d_path}" fill="none" stroke="{accent1}" stroke-width="8" stroke-opacity="0.22" stroke-linecap="round"/>')
    elems.append(f'<path d="{d_path}" fill="none" stroke="url(#curve)" stroke-width="3.2" stroke-linecap="round"/>')

    # Y-intercept highlight
    try:
        y_int = fn(0.0)
        if math.isfinite(y_int) and y_min <= y_int <= y_max:
            ix, iy = map_x(0.0), map_y(y_int)
            elems.append(f'<circle cx="{ix:.1f}" cy="{iy:.1f}" r="5.5" fill="{accent2}" stroke="#ffffff" stroke-width="2"/>')
    except Exception:
        pass

    elems.append(f'<text x="{ml}" y="28" fill="#f8fafc" font-size="16" font-weight="bold" font-family="system-ui,sans-serif">y = {_xml_esc(expr_label)}</text>')
    elems.append(f'<text x="{W - mr}" y="28" fill="#7dd3fc" font-size="12" font-family="monospace" text-anchor="end">Playard Graph SVG</text>')
    return _wrap_svg_data_uri(W, H, "".join(elems))


# ---------------------------------------------------------------------------
# 2. Procedural SVG Scenes (Space, Landscape, Cyber City, Playard Crest)
# ---------------------------------------------------------------------------

def _svg_starfield(W: int, H: int, count: int = 58) -> str:
    out: List[str] = []
    for _ in range(count):
        sx = _RNG.randint(10, W - 10)
        sy = _RNG.randint(10, int(H * 0.78))
        r = _RNG.choice([0.9, 1.2, 1.6, 2.2])
        op = round(_RNG.uniform(0.35, 0.98), 2)
        col = _RNG.choice(["#ffffff", "#bae6fd", "#e9d5ff", "#fef08a"])
        out.append(f'<circle cx="{sx}" cy="{sy}" r="{r}" fill="{col}" opacity="{op}"/>')
    return "".join(out)


def _render_space_scene_svg(prompt: str, theme: Tuple[str, str, str, Tuple[int, int, int]]) -> str:
    W, H = 640, 400
    bg0, ac1, ac2, _ = theme
    px = _RNG.randint(230, 410)
    py = _RNG.randint(145, 225)
    pr = _RNG.randint(56, 86)
    mx = px + _RNG.choice([-155, 145])
    my = _RNG.randint(75, 145)
    ring_tilt = _RNG.randint(-26, 26)
    low = prompt.lower()

    elems = [
        f'<defs>'
        f'<radialGradient id="neb" cx="50%" cy="40%" r="75%">'
        f'<stop offset="0%" stop-color="{ac2}" stop-opacity="0.32"/><stop offset="55%" stop-color="{bg0}" stop-opacity="0.96"/><stop offset="100%" stop-color="#030612"/></radialGradient>'
        f'<linearGradient id="planet" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0%" stop-color="{ac2}"/><stop offset="65%" stop-color="{ac1}"/><stop offset="100%" stop-color="#090d1f"/></linearGradient>'
        f'</defs>',
        f'<rect width="{W}" height="{H}" rx="18" fill="#030612"/>',
        f'<rect width="{W}" height="{H}" rx="18" fill="url(#neb)"/>',
        _svg_starfield(W, H, 72),
        f'<ellipse cx="{W // 2}" cy="{H // 2 + 20}" rx="280" ry="95" fill="{ac1}" opacity="0.09" transform="rotate({_RNG.randint(-15, 15)} {W // 2} {H // 2})"/>',
    ]

    if "must auk" in low or "black hole" in low:
        elems.append(f'<circle cx="{px}" cy="{py}" r="{pr + 26}" fill="none" stroke="{ac2}" stroke-width="10" opacity="0.38"/>')
        elems.append(f'<ellipse cx="{px}" cy="{py}" rx="{pr + 72}" ry="24" fill="none" stroke="#f59e0b" stroke-width="7" opacity="0.72" transform="rotate({ring_tilt} {px} {py})"/>')
        elems.append(f'<circle cx="{px}" cy="{py}" r="{pr}" fill="#020308" stroke="{ac1}" stroke-width="3"/>')
    else:
        elems.append(f'<circle cx="{px}" cy="{py}" r="{pr}" fill="url(#planet)"/>')
        elems.append(f'<ellipse cx="{px}" cy="{py}" rx="{int(pr * 1.9)}" ry="{int(pr * 0.42)}" fill="none" stroke="{ac2}" stroke-width="7" opacity="0.65" transform="rotate({ring_tilt} {px} {py})"/>')
        elems.append(f'<ellipse cx="{px}" cy="{py}" rx="{int(pr * 1.65)}" ry="{int(pr * 0.34)}" fill="none" stroke="#fef08a" stroke-width="2" opacity="0.75" transform="rotate({ring_tilt} {px} {py})"/>')

    # Moon
    elems.append(f'<circle cx="{mx}" cy="{my}" r="22" fill="#e2e8f0" opacity="0.92"/>')
    elems.append(f'<circle cx="{mx - 5}" cy="{my - 4}" r="4.5" fill="#94a3b8" opacity="0.6"/>')
    elems.append(f'<circle cx="{mx + 6}" cy="{my + 5}" r="3.2" fill="#94a3b8" opacity="0.55"/>')

    # Optional rocket or shooting comet
    if "rakett" in low or "rocket" in low or _RNG.random() < 0.65:
        rx, ry = _RNG.randint(100, 210), _RNG.randint(235, 310)
        elems.append(
            f'<g transform="translate({rx},{ry}) rotate(-35)">'
            f'<polygon points="0,-24 11,8 -11,8" fill="#f8fafc"/>'
            f'<polygon points="-11,2 -19,14 -7,10" fill="{ac1}"/>'
            f'<polygon points="11,2 19,14 7,10" fill="{ac1}"/>'
            f'<circle cx="0" cy="-6" r="4.5" fill="#38bdf8"/>'
            f'<polygon points="-6,9 6,9 0,{_RNG.randint(24, 34)}" fill="#f97316"/>'
            f'</g>'
        )

    elems.append(f'<text x="20" y="{H - 18}" fill="#cbd5e1" font-size="12" font-family="monospace">Playard AI · Local Vector Cosmos</text>')
    return _wrap_svg_data_uri(W, H, "".join(elems))


def _render_landscape_svg(prompt: str, theme: Tuple[str, str, str, Tuple[int, int, int]]) -> str:
    W, H = 640, 400
    bg0, ac1, ac2, _ = theme
    low = prompt.lower()
    is_aurora = any(k in low for k in ("virmali", "aurora", "öö", "night"))
    sun_x = _RNG.randint(150, 490)
    sun_y = _RNG.randint(120, 215)
    horizon = 265

    sky_top = "#04081a" if is_aurora else "#0f172a"
    sky_bot = "#134e4a" if is_aurora else ac1
    elems = [
        f'<defs>'
        f'<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0%" stop-color="{sky_top}"/><stop offset="62%" stop-color="{bg0}"/><stop offset="100%" stop-color="{sky_bot}"/></linearGradient>'
        f'<linearGradient id="lake" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0%" stop-color="{ac1}" stop-opacity="0.65"/><stop offset="100%" stop-color="#050b18"/></linearGradient>'
        f'</defs>',
        f'<rect width="{W}" height="{H}" rx="18" fill="url(#sky)"/>',
        _svg_starfield(W, horizon - 20, 46 if is_aurora else 22),
    ]

    if is_aurora:
        elems.append(f'<path d="M0,120 Q160,{_RNG.randint(40,95)} 320,105 T640,85 L640,175 Q460,150 320,170 T0,185 Z" fill="#34d399" opacity="0.28"/>')
        elems.append(f'<path d="M0,95 Q190,{_RNG.randint(30,75)} 390,95 T640,65 L640,135 Q410,120 230,145 T0,135 Z" fill="{ac2}" opacity="0.22"/>')

    # Sun or Moon
    orb_col = "#f8fafc" if is_aurora else "#fde047"
    elems.append(f'<circle cx="{sun_x}" cy="{sun_y}" r="{_RNG.randint(34, 52)}" fill="{orb_col}" opacity="0.92"/>')
    elems.append(f'<circle cx="{sun_x}" cy="{sun_y}" r="74" fill="{orb_col}" opacity="0.16"/>')

    # Two mountain ridges
    for layer_idx, (base_y, amp, col) in enumerate([(horizon, 125, "#1e293b"), (horizon + 4, 82, "#0f172a")]):
        pts = [f"0,{horizon}"]
        steps = 8
        for k in range(1, steps):
            px = int(W * k / steps) + _RNG.randint(-14, 14)
            py = base_y - _RNG.randint(int(amp * 0.35), amp)
            pts.append(f"{px},{py}")
        pts.append(f"{W},{horizon}")
        elems.append(f'<polygon points="{" ".join(pts)}" fill="{col}" opacity="{0.92 if layer_idx else 0.72}"/>')

    # Water lake + shimmering reflection lines
    elems.append(f'<rect x="0" y="{horizon}" width="{W}" height="{H - horizon}" fill="url(#lake)"/>')
    for row in range(6):
        ry = horizon + 18 + row * 18
        rw = max(24, 110 - row * 12 + _RNG.randint(-12, 16))
        rx = sun_x - rw // 2 + _RNG.randint(-10, 10)
        elems.append(f'<rect x="{rx}" y="{ry}" width="{rw}" height="3.5" rx="2" fill="{orb_col}" opacity="0.58"/>')

    # Foreground pine tree silhouettes on sides
    for tx in [42, 74, 104, W - 46, W - 78]:
        th = _RNG.randint(52, 86)
        elems.append(f'<polygon points="{tx},{horizon + 12 - th} {tx - 16},{horizon + 18} {tx + 16},{horizon + 18}" fill="#020617"/>')

    elems.append(f'<text x="20" y="{H - 16}" fill="#cbd5e1" font-size="12" font-family="monospace">Playard AI · Landscape SVG</text>')
    return _wrap_svg_data_uri(W, H, "".join(elems))


def _render_cyber_city_svg(theme: Tuple[str, str, str, Tuple[int, int, int]]) -> str:
    W, H = 640, 400
    bg0, ac1, ac2, _ = theme
    horizon = 250
    elems = [
        f'<defs><linearGradient id="csky" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0%" stop-color="#050414"/><stop offset="65%" stop-color="#2e1065"/><stop offset="100%" stop-color="{ac2}"/></linearGradient></defs>',
        f'<rect width="{W}" height="{H}" rx="18" fill="url(#csky)"/>',
        _svg_starfield(W, horizon - 40, 38),
        f'<circle cx="{W // 2}" cy="{horizon - 45}" r="76" fill="{ac2}" opacity="0.88"/>',
    ]
    # Synthwave sun stripes
    for s_y in range(horizon - 70, horizon, 14):
        elems.append(f'<rect x="{W // 2 - 82}" y="{s_y}" width="164" height="5" fill="#2e1065" opacity="0.72"/>')

    # Skyline buildings
    bx = 10
    while bx < W - 20:
        bw = _RNG.randint(36, 62)
        bh = _RNG.randint(75, 195)
        by = horizon - bh
        elems.append(f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" fill="#070b19" stroke="{ac1}" stroke-width="1.2"/>')
        for wy in range(by + 10, horizon - 12, 14):
            for wx in range(bx + 7, bx + bw - 9, 11):
                if _RNG.random() < 0.52:
                    wcol = _RNG.choice([ac1, "#fde047", ac2])
                    elems.append(f'<rect x="{wx}" y="{wy}" width="5" height="7" fill="{wcol}" opacity="0.85"/>')
        bx += bw + _RNG.randint(3, 10)

    # Neon perspective grid floor
    elems.append(f'<rect x="0" y="{horizon}" width="{W}" height="{H - horizon}" fill="#050312"/>')
    for gx in range(-400, W + 401, 64):
        elems.append(f'<line x1="{W // 2 + (gx - W // 2) * 0.2:.0f}" y1="{horizon}" x2="{gx}" y2="{H}" stroke="{ac1}" stroke-opacity="0.55" stroke-width="1.2"/>')
    for gy in [horizon + 10, horizon + 26, horizon + 48, horizon + 78, horizon + 114]:
        elems.append(f'<line x1="0" y1="{gy}" x2="{W}" y2="{gy}" stroke="{ac2}" stroke-opacity="0.55" stroke-width="1.2"/>')

    elems.append(f'<text x="20" y="{H - 14}" fill="#f8fafc" font-size="12" font-family="monospace">Playard AI · Synthwave City SVG</text>')
    return _wrap_svg_data_uri(W, H, "".join(elems))


def _render_playard_emblem_svg(prompt: str, theme: Tuple[str, str, str, Tuple[int, int, int]]) -> str:
    W, H = 640, 360
    bg0, ac1, ac2, _ = theme
    cx, cy = W // 2, H // 2 - 12
    title = "PLAYARD GAMES" if "playard" in prompt.lower() else prompt.strip()[:26].upper()
    sub = "CROWN IN THE YARD" if "crown" in prompt.lower() or "kroon" in prompt.lower() else "LOCAL AI STUDIO · S.2"

    elems = [
        f'<defs><radialGradient id="g0" cx="50%" cy="45%" r="65%">'
        f'<stop offset="0%" stop-color="{ac1}" stop-opacity="0.34"/><stop offset="100%" stop-color="#050914"/></radialGradient>'
        f'<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0%" stop-color="#fde047"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient></defs>',
        f'<rect width="{W}" height="{H}" rx="18" fill="#050914"/>',
        f'<rect width="{W}" height="{H}" rx="18" fill="url(#g0)"/>',
        f'<circle cx="{cx}" cy="{cy - 18}" r="112" fill="none" stroke="{ac1}" stroke-width="2.5" stroke-dasharray="10 6" opacity="0.65"/>',
        f'<circle cx="{cx}" cy="{cy - 18}" r="94" fill="rgba(15,23,42,0.85)" stroke="{ac2}" stroke-width="3"/>',
        # Golden Crown centerpiece
        f'<polygon points="{cx - 54},{cy + 14} {cx - 62},{cy - 34} {cx - 28},{cy - 8} {cx},{cy - 54} {cx + 28},{cy - 8} {cx + 62},{cy - 34} {cx + 54},{cy + 14}" fill="url(#gold)" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>',
        f'<rect x="{cx - 54}" y="{cy + 16}" width="108" height="14" rx="5" fill="#f59e0b"/>',
        f'<circle cx="{cx}" cy="{cy - 56}" r="5" fill="#38bdf8"/>',
        f'<circle cx="{cx - 62}" cy="{cy - 36}" r="4.5" fill="#ec4899"/>',
        f'<circle cx="{cx + 62}" cy="{cy - 36}" r="4.5" fill="#22c55e"/>',
        f'<text x="{cx}" y="{H - 64}" fill="#f8fafc" font-size="26" font-weight="900" font-family="system-ui,sans-serif" text-anchor="middle" letter-spacing="2">{_xml_esc(title)}</text>',
        f'<text x="{cx}" y="{H - 34}" fill="#7dd3fc" font-size="13" font-weight="700" font-family="monospace" text-anchor="middle" letter-spacing="3">{_xml_esc(sub)}</text>',
    ]
    return _wrap_svg_data_uri(W, H, "".join(elems))


# ---------------------------------------------------------------------------
# 3. Native Pure-Python Binary PNG Renderers (Pixel Art, Fractals & Plasma)
# ---------------------------------------------------------------------------

_PIXEL_SPRITES: Dict[str, Tuple[List[str], Dict[str, Tuple[int, int, int]]]] = {
    "robot": (
        [
            "......YYYY......",
            ".......YY.......",
            "....BBBBBBBB....",
            "...BBBBBBBBBB...",
            "...BBCCBBCCBB...",
            "...BBCCBBCCBB...",
            "...BBBBBBBBBB...",
            "...BBDDDDDDBB...",
            "....BBBBBBBB....",
            "..YYBBBBBBBBYY..",
            ".YY.BBGGGGGBB.YY",
            ".Y..BBGGGGGBB..Y",
            "....BBBBBBBB....",
            ".....BB..BB.....",
            "....DDD..DDD....",
            "................",
        ],
        {"B": (56, 189, 248), "C": (255, 255, 255), "D": (30, 41, 59), "Y": (250, 204, 21), "G": (168, 85, 247)},
    ),
    "cat": (
        [
            "................",
            "..OO........OO..",
            ".OOOO......OOOO.",
            ".OOPOOOOOOOOOPO.",
            ".OOOOOOOOOOOOOO.",
            ".OOGGOOOOOOGGOO.",
            ".OOGGOOOOOOGGOO.",
            ".OOOOOOPPOOOOOO.",
            "..OOOOOOOOOOOO..",
            "...OOOWWWWOOO...",
            "...OOOOOOOOOO...",
            "..OOOOOOOOOOOO..",
            "..OO.OOOOOO.OO..",
            "..OO.OO..OO.OO..",
            ".....WW..WW.....",
            "................",
        ],
        {"O": (249, 115, 22), "P": (244, 114, 182), "G": (56, 189, 248), "W": (248, 250, 252)},
    ),
    "crown": (
        [
            "................",
            ".......YY.......",
            "..Y...YYYY...Y..",
            ".YYY..YYYY..YYY.",
            ".YYY.YYYYYY.YYY.",
            ".YYYYYYYYYYYYYY.",
            ".YYCYYRYYYYBYYY.",
            ".YYYYYYYYYYYYYY.",
            ".YYYYYYYYYYYYYY.",
            ".GGGGGGGGGGGGGG.",
            ".GGGGGGGGGGGGGG.",
            "................",
            "................",
            "................",
            "................",
            "................",
        ],
        {"Y": (250, 204, 21), "G": (217, 119, 6), "C": (56, 189, 248), "R": (244, 63, 94), "B": (168, 85, 247)},
    ),
    "heart": (
        [
            "................",
            "...RRRR..RRRR...",
            "..RRRRRRRRRRRR..",
            ".RRWWRRRRRRRRRR.",
            ".RRWRRRRRRRRRRR.",
            ".RRRRRRRRRRRRRR.",
            "..RRRRRRRRRRRR..",
            "...RRRRRRRRRR...",
            "....RRRRRRRR....",
            ".....RRRRRR.....",
            "......RRRR......",
            ".......RR.......",
            "................",
            "................",
            "................",
            "................",
        ],
        {"R": (244, 63, 94), "W": (255, 228, 230)},
    ),
    "sword": (
        [
            "............WW..",
            "...........WCCW.",
            "..........WCCW..",
            ".........WCCW...",
            "........WCCW....",
            ".......WCCW.....",
            "......WCCW......",
            "....YYCCW.......",
            ".....YYY........",
            "...BBYYY........",
            "..BBBY..........",
            ".BBB............",
            ".BB.............",
            "................",
            "................",
            "................",
        ],
        {"W": (248, 250, 252), "C": (125, 211, 252), "Y": (250, 204, 21), "B": (146, 64, 14)},
    ),
    "dog": (
        [
            "................",
            "..BB........BB..",
            ".BBBB......BBBB.",
            ".BBYYYYYYYYYYBB.",
            ".BBYKKYYYYKKYBB.",
            "..YYYYYYYYYYYY..",
            "..YYYYYKKYYYYY..",
            "...YYYYRRYYYY...",
            "....YYYYYYYY....",
            "...BBBBBBBBBB...",
            "..YYYYYYYYYYYY..",
            "..YYYYYYYYYYYY..",
            "..YY.YYYYYY.YY..",
            "..YY.YY..YY.YY..",
            "................",
            "................",
        ],
        {"B": (120, 53, 15), "Y": (217, 119, 6), "K": (15, 23, 42), "R": (244, 63, 94)},
    ),
    "car": (
        [
            "................",
            "................",
            "....RRRRRRRR....",
            "...RRCCCCCCRR...",
            "..RRCCCCCCCCRR..",
            ".RRRRRRRRRRRRRR.",
            ".YRRRRRRRRRRRRO.",
            ".RRRRRRRRRRRRRR.",
            "..KKKKKKKKKKKK..",
            "..KWWK....KWWK..",
            "..KWWK....KWWK..",
            "...KK......KK...",
            "................",
            "................",
            "................",
            "................",
        ],
        {"R": (239, 68, 68), "C": (125, 211, 252), "Y": (253, 224, 71), "O": (249, 115, 22), "K": (15, 23, 42), "W": (203, 213, 225)},
    ),
    "house": (
        [
            ".......RR.......",
            "......RRRR......",
            ".....RRRRRR.....",
            "....RRRRRRRR....",
            "...RRRRRRRRRR...",
            "..RRRRRRRRRRRR..",
            "..WWWWWWWWWWWW..",
            "..WWCCWWWWCCWW..",
            "..WWCCWWWWCCWW..",
            "..WWWWBBBBWWWW..",
            "..WWWWBBBBWWWW..",
            "..WWWWBYBBWWWW..",
            "..WWWWBBBBWWWW..",
            "..GGGGGGGGGGGG..",
            "................",
            "................",
        ],
        {"R": (239, 68, 68), "W": (241, 245, 249), "C": (56, 189, 248), "B": (146, 64, 14), "Y": (250, 204, 21), "G": (34, 197, 94)},
    ),
    "tree": (
        [
            "......GGGG......",
            "....GGGGGGGG....",
            "...GGLGGGGGGG...",
            "..GGGGGGGGGGGG..",
            "..GGGGGGLGGGGG..",
            "...GGGGGGGGGG...",
            "..GGGGGGGGGGGG..",
            ".GGLGGGGGGGGGGG.",
            "..GGGGGGGGGGGG..",
            "....GGGGGGGG....",
            "......BBBB......",
            "......BBBB......",
            "......BBBB......",
            "....GGGGGGGG....",
            "................",
            "................",
        ],
        {"G": (22, 163, 74), "L": (134, 239, 172), "B": (120, 53, 15)},
    ),
}


def _render_pixel_sprite_png(prompt: str, theme: Tuple[str, str, str, Tuple[int, int, int]]) -> Tuple[str, str]:
    low = prompt.lower()
    picked_name = "procedural"
    grid: Optional[List[str]] = None
    cmap: Dict[str, Tuple[int, int, int]] = {}

    if any(k in low for k in ("kass", "cat", "kiisu")):
        picked_name = "cat"
    elif any(k in low for k in ("koer", "dog", "kuts")):
        picked_name = "dog"
    elif any(k in low for k in ("auto", "car", "masin")):
        picked_name = "car"
    elif any(k in low for k in ("maja", "kodu", "house", "home")):
        picked_name = "house"
    elif any(k in low for k in ("puu", "tree", "kuusk")):
        picked_name = "tree"
    elif any(k in low for k in ("robot", "ai ", "bot ")):
        picked_name = "robot"
    elif any(k in low for k in ("kroon", "crown", "kuninga")):
        picked_name = "crown"
    elif any(k in low for k in ("süda", "heart", "armastus")):
        picked_name = "heart"
    elif any(k in low for k in ("mõõk", "sword", "tera")):
        picked_name = "sword"

    if picked_name in _PIXEL_SPRITES:
        grid, base_cmap = _PIXEL_SPRITES[picked_name]
        cmap = dict(base_cmap)
    else:
        # Procedurally mirror-generate an original 16x16 symmetric pixel-art sprite!
        _, _, _, accent_rgb = theme
        alt_rgb = (_RNG.randint(120, 255), _RNG.randint(120, 255), _RNG.randint(120, 255))
        cmap = {"A": accent_rgb, "B": alt_rgb, "W": (248, 250, 252), "E": (15, 23, 42)}
        rows: List[str] = ["." * 16]
        for r in range(1, 15):
            half = []
            for c in range(8):
                dist = abs(r - 7.5) / 7.5 + abs(c - 7.5) / 7.5
                p = 0.72 - 0.42 * dist
                if c >= 5 and r in (5, 6):
                    half.append("W" if c == 5 else "E")
                elif _RNG.random() < p:
                    half.append("A" if _RNG.random() < 0.7 else "B")
                else:
                    half.append(".")
            rows.append("".join(half + half[::-1]))
        rows.append("." * 16)
        grid = rows
        picked_name = "pixel-creature"

    scale = 12
    size = 16 * scale  # 192x192 crisp PNG
    _, _, _, ac_rgb = theme
    scanlines: List[bytes] = []
    for y in range(size):
        gy = y // scale
        bg_row_tint = int(12 + 22 * (y / size))
        row_bytes = bytearray()
        for x in range(size):
            gx = x // scale
            ch = grid[gy][gx]
            if ch != "." and ch in cmap:
                r0, g0, b0 = cmap[ch]
                # Subtle inner bevel highlight
                if (x % scale == 0 or y % scale == 0) and r0 < 235:
                    row_bytes.extend((min(255, r0 + 18), min(255, g0 + 18), min(255, b0 + 18)))
                else:
                    row_bytes.extend((r0, g0, b0))
            else:
                checker = 6 if ((gx + gy) % 2 == 0) else 0
                row_bytes.extend((
                    min(255, 8 + checker + (ac_rgb[0] // 22)),
                    min(255, 14 + checker + bg_row_tint // 2),
                    min(255, 30 + bg_row_tint + (ac_rgb[2] // 14)),
                ))
        scanlines.append(bytes(row_bytes))

    return _encode_png_rgb(size, size, scanlines), picked_name


def _render_fractal_or_plasma_png(is_fractal: bool, theme: Tuple[str, str, str, Tuple[int, int, int]]) -> str:
    W, H = 144, 96
    _, _, _, ac = theme
    scanlines: List[bytes] = []
    max_iter = 22
    zoom = _RNG.uniform(0.9, 1.35)
    ox = _RNG.uniform(-0.65, -0.35)
    oy = _RNG.uniform(-0.22, 0.22)
    p1 = _RNG.uniform(0.06, 0.14)
    p2 = _RNG.uniform(0.07, 0.15)
    phase = _RNG.uniform(0.0, 6.28)

    for py in range(H):
        row = bytearray()
        for px in range(W):
            if is_fractal:
                cx = ox + (px / W - 0.5) * (3.1 / zoom)
                cy = oy + (py / H - 0.5) * (2.1 / zoom)
                zx = zy = 0.0
                it = 0
                while zx * zx + zy * zy <= 4.0 and it < max_iter:
                    zx, zy = zx * zx - zy * zy + cx, 2.0 * zx * zy + cy
                    it += 1
                if it == max_iter:
                    row.extend((6, 10, 22))
                else:
                    t = it / max_iter
                    r = int(min(255, 25 + ac[0] * t * 1.4 + 140 * math.sin(t * 4.5) ** 2))
                    g = int(min(255, 20 + ac[1] * t * 1.3 + 95 * t))
                    b = int(min(255, 60 + ac[2] * (1.0 - t * 0.4) + 120 * t))
                    row.extend((r, g, b))
            else:
                v = (
                    math.sin(px * p1 + phase)
                    + math.cos(py * p2 - phase * 0.7)
                    + math.sin((px + py) * 0.08 + phase)
                ) / 3.0
                k = (v + 1.0) * 0.5
                r = int(min(255, max(0, ac[0] * 0.45 + 155 * (0.5 + 0.5 * math.sin(k * 6.28)))))
                g = int(min(255, max(0, ac[1] * 0.45 + 145 * (0.5 + 0.5 * math.sin(k * 6.28 + 2.1)))))
                b = int(min(255, max(0, ac[2] * 0.5 + 165 * (0.5 + 0.5 * math.sin(k * 6.28 + 4.2)))))
                row.extend((r, g, b))
        scanlines.append(bytes(row))
    return _encode_png_rgb(W, H, scanlines)


def _render_abstract_geom_svg(prompt: str, theme: Tuple[str, str, str, Tuple[int, int, int]]) -> str:
    W, H = 640, 400
    bg0, ac1, ac2, _ = theme
    cx, cy = W // 2, H // 2
    elems = [
        f'<defs><radialGradient id="ag" cx="50%" cy="50%" r="70%">'
        f'<stop offset="0%" stop-color="{ac1}" stop-opacity="0.32"/><stop offset="100%" stop-color="#050816"/></radialGradient></defs>',
        f'<rect width="{W}" height="{H}" rx="18" fill="#050816"/>',
        f'<rect width="{W}" height="{H}" rx="18" fill="url(#ag)"/>',
        _svg_starfield(W, H, 36),
    ]
    n_pts = _RNG.randint(7, 13)
    pts: List[Tuple[int, int]] = []
    for i in range(n_pts):
        ang = (2.0 * math.pi * i) / n_pts + _RNG.uniform(-0.18, 0.18)
        rad = _RNG.randint(65, 145)
        px = int(cx + math.cos(ang) * rad * 1.35)
        py = int(cy + math.sin(ang) * rad * 0.85)
        pts.append((px, py))

    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 2) % len(pts)]
        elems.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{ac1}" stroke-opacity="0.45" stroke-width="2"/>')
    for px, py in pts:
        elems.append(f'<circle cx="{px}" cy="{py}" r="{_RNG.randint(6, 16)}" fill="{_RNG.choice([ac1, ac2, "#f8fafc"])}" opacity="0.82"/>')

    elems.append(f'<circle cx="{cx}" cy="{cy}" r="36" fill="none" stroke="{ac2}" stroke-width="3" opacity="0.88"/>')
    label = _xml_esc(prompt.strip()[:36] or "Playard Generative Vector")
    elems.append(f'<text x="20" y="{H - 18}" fill="#e2e8f0" font-size="13" font-family="monospace">{label} · s.2 SVG</text>')
    return _wrap_svg_data_uri(W, H, "".join(elems))


# ---------------------------------------------------------------------------
# Public Tool Entry Point
# ---------------------------------------------------------------------------

def try_generate_local_image(msg: str, frame: Dict[str, Any], is_et: bool) -> Optional[Dict[str, Any]]:
    """Detect image/plot/logo/pixel-art prompts broadly across multi-word phrasings and typos."""
    raw = msg.strip()
    norm = normalize_text(raw, repair_typos=True).lower()
    match_txt = f"{raw.lower()} {norm}"

    # Do not hijack coding tutorials or questions merely asking *about* formats/concepts
    if any(k in match_txt for k in ("mis on png", "mis on svg", "what is png", "what is svg", "kuidas sa pilte")):
        return None
    if any(k in match_txt for k in ("pythonis", "javascript", "kood", "funktsioon")) and not words_match_intent(match_txt, ("graafik", "pilt", "joonista"), max_d=1):
        return None

    wants_plot = (
        words_match_intent(match_txt, ("graafik", "diagramm", "chart", "graph"), max_d=1)
        or norm.startswith("plot ")
        or (
            bool(re.search(r"\by\s*=\s*[-+()\d\s*x^/a-z]+", raw.lower()))
            and words_match_intent(match_txt, ("joonista", "tee", "näita", "kuva", "draw", "plot"), max_d=1)
        )
    )
    wants_logo = any(k in match_txt for k in _LOGO_TRIGGERS) or (
        words_match_intent(match_txt, ("logo", "banner", "embleem"), max_d=0)
        and words_match_intent(match_txt, ("joonista", "genereeri", "loo", "tee", "teha", "make", "draw", "create", "design"), max_d=1)
    )
    has_draw_verb = words_match_intent(
        match_txt,
        ("joonista", "genereeri", "loo", "valmista", "näita", "kuva", "draw", "generate", "create", "paint", "sketch", "render", "illustrate", "plot"),
        max_d=1,
    ) or bool(re.search(r"\b(?:te|tee|teha|tegid|teeksid|saaksid|make)\b", match_txt))
    has_img_noun = words_match_intent(
        match_txt,
        ("pilt", "pildi", "pilti", "pilte", "pildike", "joonis", "illustratsioon", "piksel", "pixel", "fraktaal", "fractal", "mandelbrot", "plasma", "image", "picture", "drawing", "artwork", "poster"),
        max_d=1,
    )
    has_standalone_draw = words_match_intent(match_txt, ("joonista", "sketch", "paint", "fraktaal", "mandelbrot", "pikselpilt"), max_d=1) or norm in ("pilt", "image", "kunst", "art")

    wants_img = wants_plot or wants_logo or (has_draw_verb and has_img_noun) or has_standalone_draw or bool(re.match(r"^(?:pilt|suvaline pilt|image|picture)\b", norm))
    if not wants_img:
        return None
    if re.match(r"^(?:mis on|what is|kes tegi|who made)\b", norm) and not has_draw_verb:
        return None

    theme = _pick_theme(match_txt)
    cleaned_subj = re.sub(
        r"\b(?:palun|kas|sa|saaksid|oskad|võiksid|te|tee|teha|tegid|teeksid|joonista\w*|genereeri\w*|loo|luua|valmista\w*|näita|kuva|mulle|meile|sulle|üks|ühe|mingi|suvalin\w*|suvalis\w*|lahe\w*|ilus\w*|väik\w*|värsk\w*|uus|uue|teemal|kohta|pilt\w*|pildi|pilti|pilte|joonis\w*|draw|generate|create|make|render|paint|sketch|plot|me|a|an|the|any|random|cool|nice|image|picture|of|about|please)\b",
        " ",
        norm,
        flags=re.IGNORECASE,
    )
    subject = re.sub(r"\s+", " ", cleaned_subj).strip(" ?!.,") or ("suvaline kunst" if is_et else "creative art")

    # 1. Try plotting a math expression if requested or detected
    if wants_plot:
        m_expr = re.search(r"(?:y|f\(x\)|g\(x\))\s*=\s*([^\n;?!]+)", raw, re.IGNORECASE)
        candidate_expr = m_expr.group(1).strip() if m_expr else ""
        if candidate_expr:
            candidate_expr = re.sub(r"\s+(?:graafik\w*|pilt\w*|joonis\w*|plot|graph|chart|palun|please)\b.*$", "", candidate_expr, flags=re.IGNORECASE).strip()
        if not candidate_expr:
            for kws, default_e in ((("sin", "siinus"), "sin(x)"), (("cos", "koosinus"), "cos(x)"), (("ruut", "parabool", "x^2"), "x^2"), (("kuup", "x^3"), "x^3")):
                if any(k in match_txt for k in kws):
                    candidate_expr = default_e
                    break
            else:
                if "x" in match_txt:
                    candidate_expr = re.sub(r".*?(?:graafik\w*|plot)\s*", "", norm).strip() or "x^2"
        parsed = _safe_eval_func(candidate_expr) if candidate_expr else None
        if parsed:
            expr_lbl, fn = parsed
            uri = _render_math_graph_svg(expr_lbl, fn, theme)
            cap = f"Matemaatiline funktsioonigraafik y = {expr_lbl}" if is_et else f"Plotted function graph y = {expr_lbl}"
            reply = (
                f"📈 Joonistasin funktsiooni **`y = {expr_lbl}`** graafiku otse `s.2` vektorimootoris:\n\n![{cap}]({uri})"
                if is_et
                else f"📈 Plotted **`y = {expr_lbl}`** locally on `s.2`:\n\n![{cap}]({uri})"
            )
            return {
                "tool": "local_image_gen",
                "topic": f"Graph y={expr_lbl}",
                "summary": f"Plotted SVG graph y={expr_lbl}",
                "thought": f"2. Parsisin funktsiooni `y = {expr_lbl}` ja renderdasin kohaliku SVG graafiku ilma välise API-ta.",
                "reply": reply,
            }

    # 2. Explicit Local Generators (Fractals, Plasma, Pixel Art, SVG Vector, Playard Emblem)
    wants_local_only = words_match_intent(
        match_txt,
        ("piksel", "pixel", "sprite", "fraktaal", "mandelbrot", "julia", "fractal", "plasma", "svg", "kohalik", "local", "vektor", "vector"),
        max_d=1,
    ) or "8-bit" in match_txt or "pikselpilt" in match_txt
    wants_playard_badge = "playard" in match_txt or (
        wants_logo and any(k in match_txt for k in ("playard", "embleem", "kroon", "banner"))
    )

    # 3. Hybrid Real AI Diffusion (Pollinations.ai) for free-text / creative art prompts
    if not wants_local_only and not wants_playard_badge:
        en_prompt, display_subj = _translate_prompt_for_neural(subject, match_txt, norm)
        fetched = _fetch_neural_ai_image(en_prompt)
        if fetched:
            img_url, fmt_lbl = fetched
            cap = f"AI pilt ({display_subj})" if is_et else f"AI Art ({display_subj})"
            reply = (
                f"🎨 Genereerisin sulle värske päris tehisintellekti pildi (**{display_subj}** · {fmt_lbl}):\n\n![{cap}]({img_url})"
                if is_et
                else f"🎨 Generated fresh AI artwork (**{display_subj}** · {fmt_lbl}):\n\n![{cap}]({img_url})"
            )
            return {
                "tool": "neural_image_gen",
                "topic": display_subj,
                "summary": f"Generated neural AI image ({display_subj})",
                "thought": f"2. Tõlkisin visuaalkäsu (`{en_prompt[:70]}`) ja genereerisin värske päris AI-pildi ({fmt_lbl}).",
                "reply": reply,
            }

    # 4. Native Binary PNG (fractals, plasma, pixel-art sprites, or local fallback)
    is_fractal = words_match_intent(match_txt, ("fraktaal", "mandelbrot", "julia", "fractal"), max_d=1)
    is_plasma = any(k in match_txt for k in ("plasma", "lain", "abstrakt", "abstract", "png"))
    is_pixel = words_match_intent(
        match_txt,
        ("piksel", "pixel", "kass", "koer", "dog", "auto", "car", "maja", "house", "puu", "tree", "robot", "kroon", "crown", "heart", "sword"),
        max_d=0,
    ) or any(k in match_txt for k in ("süda", "mõõk", "kuts", "kiisu", "pikselpilt", "sprite"))
    if is_fractal or is_plasma:
        uri = _render_fractal_or_plasma_png(is_fractal, theme)
        kind_lbl = "Mandelbrot fraktaal PNG" if is_fractal else "Värviline laineplasma PNG"
        cap = f"{kind_lbl} — {subject}" if is_et else f"Generated {kind_lbl}"
        reply = (
            f"🖼️ Genereerisin puhtas Pythonis päris **PNG**-pildi (**`{kind_lbl}`**) teemal *{subject}*:\n\n![{cap}]({uri})"
            if is_et
            else f"🖼️ Rendered a native **PNG** image (**{kind_lbl}**) locally:\n\n![{cap}]({uri})"
        )
        return {
            "tool": "local_image_gen",
            "topic": subject,
            "summary": f"Generated local {kind_lbl}",
            "thought": "2. Arvutasin pikslikaardi ja pakkisin selle kohapeal päris RGB PNG-ks (`zlib`).",
            "reply": reply,
        }

    if is_pixel:
        uri, sp_name = _render_pixel_sprite_png(match_txt, theme)
        cap = f"Pikselkunst ({sp_name}) — {subject}" if is_et else f"Pixel art ({sp_name})"
        reply = (
            f"🎨 Valmis! Joonistasin kohapeal **192×192 PNG** pikselpildi (**{sp_name}**):\n\n![{cap}]({uri})"
            if is_et
            else f"🎨 Done! Rendered a local **192×192 PNG** pixel sprite (**{sp_name}**):\n\n![{cap}]({uri})"
        )
        return {
            "tool": "local_image_gen",
            "topic": subject,
            "summary": f"Generated PNG pixel art ({sp_name})",
            "thought": f"2. Joonistasin piksliruudustikust värvilise 24-bit PNG-pildi (`{sp_name}`).",
            "reply": reply,
        }

    # 5. Thematic SVG Scene Builders (Space, Landscape, Cyber City, Playard Emblem) or Random Mix
    if words_match_intent(match_txt, ("kosmos", "kosmose", "kosmosest", "planeet", "täht", "galaktika", "rakett", "space", "planet", "rocket", "moon"), max_d=1) or "must auk" in match_txt or "black hole" in match_txt:
        uri, mode = _render_space_scene_svg(match_txt, theme), "Kosmosestseen"
    elif words_match_intent(match_txt, ("linn", "küberlinn", "cyber", "neon", "synthwave", "tulevik", "city"), max_d=1):
        uri, mode = _render_cyber_city_svg(theme), "Küberlinn"
    elif words_match_intent(match_txt, ("mäed", "meri", "päikeseloojang", "mets", "loodus", "virmalised", "aurora", "mountain", "sunset", "ocean", "nature"), max_d=1) or " öö" in match_txt:
        uri, mode = _render_landscape_svg(match_txt, theme), "Maastik"
    elif wants_logo or any(k in match_txt for k in ("playard", "crown", "banner", "embleem")):
        uri, mode = _render_playard_emblem_svg(subject, theme), "Playard embleem"
    else:
        pick_mode = _RNG.choice(["space", "landscape", "cyber", "pixel", "plasma", "geom"])
        if pick_mode == "space":
            uri, mode = _render_space_scene_svg(match_txt, theme), "Kosmosekunst"
        elif pick_mode == "landscape":
            uri, mode = _render_landscape_svg(match_txt, theme), "Loodusstseen"
        elif pick_mode == "cyber":
            uri, mode = _render_cyber_city_svg(theme), "Neoonlinn"
        elif pick_mode == "pixel":
            uri, sp = _render_pixel_sprite_png(match_txt, theme)
            mode = f"Pikselkunst ({sp})"
        elif pick_mode == "plasma":
            uri, mode = _render_fractal_or_plasma_png(False, theme), "Abstraktne PNG"
        else:
            uri, mode = _render_abstract_geom_svg(subject, theme), "Geomeetriline kunst"

    cap = f"{mode}: {subject}"
    reply = (
        f"🎨 Genereerisin sulle kohapeal serveris `s.2` värske pildi (**{mode}** — *{subject}*):\n\n![{cap}]({uri})"
        if is_et
        else f"🎨 Generated locally on `s.2` (**{mode}** — *{subject}*):\n\n![{cap}]({uri})"
    )
    return {
        "tool": "local_image_gen",
        "topic": subject,
        "summary": f"Generated local {mode}",
        "thought": f"2. Genereerisin kohaliku pildimootoriga värske pildi stiilis `{mode}` (välist API-d ei kasutatud).",
        "reply": reply,
    }


# ---------------------------------------------------------------------------
# Hybrid Neural AI Diffusion (Pollinations.ai) + Estonian Visual Translator
# ---------------------------------------------------------------------------

_IMAGES_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "images")
_MAX_CACHED_IMAGES = 100

_ET_PHRASES_TO_EN: List[Tuple[str, str]] = [
    ("must auk", "glowing supermassive black hole bending starlight in deep space"),
    ("päikeseloojang", "dramatic golden and magenta sunset sky over shimmering horizon"),
    ("päikesetõus", "glowing warm sunrise over misty landscape"),
    ("kosmoselaev", "futuristic sleek sci-fi spaceship flying through colorful nebula"),
    ("piraadilaev", "epic wooden pirate galleon ship sailing across dramatic waves"),
    ("jäädraakon", "majestic crystalline ice dragon breathing frost glow"),
    ("tulidraakon", "epic fiery golden dragon soaring above volcanic peaks"),
    ("virmalised", "vibrant green and purple aurora borealis northern lights over night mountains"),
    ("õhupall", "colorful vintage hot air balloon floating above clouds"),
    ("jäätis", "delicious colorful artisanal ice cream cone with sparkles"),
    ("küberlinn", "futuristic neon cyberpunk metropolis with flying cars and rain reflections"),
    ("kummitus", "mystical glowing ethereal ghost floating in moonlit mist"),
    ("üksarvik", "majestic luminous unicorn in enchanted fairytale forest"),
    ("ükssarvik", "majestic luminous unicorn in enchanted fairytale forest"),
]

_ET_TO_EN_ART: Dict[str, str] = {
    "kosmos": "deep outer space with colorful nebulas, planets and stars",
    "galaktika": "spiral glowing galaxy filled with cosmic stardust",
    "planeet": "detailed alien exoplanet with glowing rings in space",
    "täht": "radiant glowing stars and cosmic dust",
    "kuu": "luminous detailed full moon in starry night sky",
    "päike": "radiant golden sunbeams piercing dramatic clouds",
    "rakett": "sleek sci-fi rocket blasting off toward distant stars",
    "astronaut": "astronaut floating in colorful cosmic nebula",
    "tulnukas": "friendly sci-fi glowing alien explorer on futuristic world",
    "robot": "sleek futuristic glowing sci-fi robot with neon details",
    "küborg": "futuristic cyberpunk android with holographic visor",
    "auto": "sleek futuristic sports car with dramatic neon lighting",
    "superauto": "exotic hypercar speeding through neon reflections",
    "mootorratas": "futuristic neon cyber motorcycle",
    "rong": "high speed futuristic bullet train crossing glowing bridge",
    "lennuk": "sleek jet aircraft soaring above sunlit golden clouds",
    "laev": "majestic sailing ship gliding across turquoise ocean waves",
    "paat": "wooden boat floating on calm glowing lake at twilight",
    "jalgratas": "vintage bicycle on cobblestone street in golden light",
    "kass": "cute majestic fluffy cat with expressive luminous eyes",
    "kiisu": "adorable fluffy kitten with starry reflections",
    "koer": "cute joyful golden fluffy dog portrait",
    "kutsu": "adorable playful puppy in sunlit meadow",
    "kutsikas": "adorable playful puppy with warm sunlight",
    "hunt": "majestic glowing arctic wolf under starry aurora sky",
    "rebane": "vibrant mystical red fox in enchanted glowing forest",
    "karu": "noble grizzly bear standing beside rushing mountain river",
    "tiiger": "fierce majestic bengal tiger in misty jungle rays",
    "lõvi": "regal lion with golden mane in dramatic savanna sunset",
    "öökull": "wise mystical owl perched in enchanted moonlit forest",
    "kotkas": "majestic golden eagle soaring high over snowy mountain peaks",
    "lind": "colorful exotic songbird on blooming branch",
    "liblikas": "iridescent glowing butterfly with jewel-like wings",
    "kala": "vibrant tropical glowing fish in crystal coral reef",
    "hai": "powerful great white shark cruising through sunlit blue ocean beams",
    "vaal": "majestic humpback whale swimming gracefully under bioluminescent surface",
    "delfiin": "playful dolphin leaping out of sparkling turquoise waves",
    "kaheksajalg": "colorful bioluminescent octopus gliding through deep reef",
    "draakon": "epic majestic fantasy dragon with shimmering scales and glowing wings",
    "fööniks": "radiant fiery phoenix rising with golden embers",
    "hobune": "majestic galloping wild horse through glowing mist",
    "ühendarvik": "majestic luminous unicorn in enchanted forest",
    "maja": "cozy fairytale cottage with warm glowing windows in lush garden",
    "loss": "grand medieval fantasy castle perched atop dramatic cliff at sunset",
    "palee": "ornate crystal fantasy palace glowing with golden light",
    "torn": "ancient mystical wizard tower surrounded by floating lanterns",
    "puumaja": "magical multi-level treehouse illuminated by warm fairy lights",
    "linn": "vibrant futuristic skyline city glowing at twilight",
    "küla": "charming cozy fairytale village in misty green valley",
    "mägi": "dramatic snow-capped alpine mountain peaks bathed in sunset alpenglow",
    "mäed": "dramatic snow-capped mountain range bathed in twilight light",
    "meri": "dramatic crystal ocean waves catching golden sunlight",
    "ookean": "vast bioluminescent ocean under starry night sky",
    "rand": "tropical turquoise palm beach at glowing golden sunset",
    "saar": "magical floating island paradise with cascading waterfalls",
    "järv": "mirror-still alpine lake reflecting aurora night sky",
    "jõgi": "winding crystal mountain river through autumn valley",
    "kosk": "spectacular towering waterfall surrounded by lush mossy cliffs",
    "mets": "enchanted sun-drenched forest with volumetric light rays",
    "džungel": "lush vibrant emerald jungle with glowing exotic flora",
    "kõrb": "vast golden desert dunes under dramatic starry twilight sky",
    "vulkaan": "dramatic glowing volcano erupting sparks beneath dark stormy sky",
    "laava": "glowing molten lava river winding across dark basalt rock",
    "lumi": "serene winter wonderland forest covered in sparkling fresh snow",
    "vihm": "atmospheric neon street scene with glowing rain puddles",
    "torm": "dramatic lightning storm illuminating dark ocean clouds",
    "äike": "electric violet lightning bolts over dramatic landscape",
    "vikerkaar": "radiant colorful double rainbow arching over green valley",
    "puu": "ancient majestic glowing fantasy tree of life",
    "lill": "vibrant blooming flowers bathed in soft golden morning dew",
    "lilled": "lush colorful botanical garden filled with sunlit flowers",
    "roos": "detailed crimson velvet rose with glowing morning dewdrops",
    "tuli": "swirling stylized golden flames and glowing embers",
    "vesi": "crystal clear rippling water catching turquoise light",
    "süda": "luminous faceted crystal heart floating in dreamy cosmic light",
    "mõõk": "ornate legendary glowing fantasy sword resting on ancient stone",
    "kilp": "ornate golden medieval shield engraved with royal crest",
    "kroon": "regal jewel-encrusted golden crown gleaming dramatically",
    "teemant": "brilliant shimmering prism crystal diamond refracting rainbow light",
    "kuld": "gleaming liquid gold filigree",
    "hõbe": "polished glowing silver",
    "neoon": "vibrant glowing cyberpunk neon",
    "punane": "vibrant crimson red",
    "sinine": "deep sapphire blue",
    "roheline": "lush emerald green",
    "kollane": "radiant golden yellow",
    "lilla": "mystical amethyst purple",
    "roosa": "dreamy sakura pink",
    "oranž": "fiery tangerine orange",
    "must": "sleek obsidian black",
    "valge": "pure luminous white",
    "tume": "dramatic dark atmospheric",
    "helendav": "bioluminescent glowing",
    "maagiline": "magical enchanted",
    "futuristlik": "ultra-futuristic sci-fi",
    "rüütel": "noble armored fantasy knight in dramatic heroic pose",
    "sõdalane": "epic fantasy warrior standing on cliff overlook",
    "maag": "wise arcane wizard casting swirling starry magic",
    "nõid": "mystical forest sorceress surrounded by glowing fireflies",
    "kuningas": "noble fantasy king wearing golden crown",
    "kuninganna": "regal fantasy queen in ornate starry gown",
    "ingel": "radiant celestial angel with luminous wings above clouds",
    "piraat": "adventurous pirate captain overlooking misty harbor",
    "kohv": "steaming latte art coffee cup on cozy wooden cafe table",
    "kook": "decadent colorful layered cake topped with berries",
    "pizza": "mouthwatering artisan wood-fired pizza with melted cheese",
    "õun": "glossy crisp ruby apple resting on rustic wood",
    "maasikas": "fresh vibrant strawberries with dewdrops",
    "kitarr": "sleek electric guitar surrounded by colorful energy sparks",
    "klaver": "ornate black grand piano bathed in dramatic concert stage light",
    "kaks": "two",
    "kolm": "three",
    "suur": "giant majestic",
    "väike": "tiny cute",
    "vana": "ancient weathered",
    "uus": "modern sleek",
    "ilus": "breathtakingly detailed",
    "lahe": "epic dynamic",
    "õhtu": "golden twilight evening",
    "öö": "starlit midnight",
    "kuldne": "gleaming golden",
    "hõbedane": "gleaming polished silver",
    "pilv": "fluffy glowing cumulus clouds",
    "pilved": "dramatic illuminated sky clouds",
}

_RANDOM_NEURAL_PROMPTS: List[Tuple[str, str]] = [
    ("Küberpungi neoonlinn vihmas", "futuristic cyberpunk neon metropolis with glowing rain reflections and flying cars, cinematic lighting, highly detailed digital art"),
    ("Kosmoseastronaut udukogus", "astronaut floating calmly through a vibrant multicolored cosmic nebula with distant ringed planets, crisp sci-fi concept art"),
    ("Kuldne mehaaniline draakon", "intricate golden clockwork steampunk dragon perched on ancient mountain spire at sunset, epic fantasy digital painting"),
    ("Hõljuv saar ja kosed", "magical floating sky island with lush emerald temples and cascading waterfalls illuminated by warm sunset rays, studio fantasy art"),
    ("Bioluminestsentne võlumets", "enchanted twilight forest with glowing turquoise crystal mushrooms and floating fireflies, dreamy atmospheric art"),
    ("Virmalised ja jääloss", "spectacular aurora borealis northern lights dancing over a gleaming crystal ice palace and mirror lake, ultra detailed art"),
    ("Kass kosmoseraketiga", "cute fluffy cat wearing a miniature retro sci-fi spacesuit sitting beside a colorful rocket on the moon, whimsical digital art"),
    ("Piraadilaev tormisel merel", "majestic ancient pirate galleon ship cresting luminous ocean waves under dramatic lightning sky, oil painting digital art"),
    ("Tulevikuline neoonauto", "sleek futuristic hypercar drifting along a neon mountain highway at twilight, synthwave cinematic art"),
    ("Fööniks tulesädemetes", "radiant fiery golden phoenix rising gracefully with swirling glowing embers against deep indigo night sky, fantasy artwork"),
    ("Veealune korallitempel", "sunlit underwater ancient temple ruin surrounded by colorful tropical fish and glowing coral reefs, crisp concept art"),
    ("Kristallist raamatukogu", "vast magical grand library with floating glowing lanterns and towering spiral bookshelves, warm fantasy illustration"),
]

_STYLE_FINISHES: Tuple[str, ...] = (
    "digital art, cinematic volumetric lighting, vibrant colors, highly detailed, sharp focus",
    "rich concept art, dramatic lighting, intricate textures, vivid atmosphere, crisp details",
    "masterpiece illustration, glowing highlights, depth of field, vibrant palette, 4k",
)


def _levenshtein_le1(a: str, b: str) -> bool:
    """Fast check whether two lowercase strings have edit distance <= 1."""
    if a == b:
        return True
    la, lb = len(a), len(b)
    if abs(la - lb) > 1:
        return False
    if la == lb:
        return sum(1 for ch1, ch2 in zip(a, b) if ch1 != ch2) <= 1
    if la > lb:
        a, b = b, a
        la, lb = lb, la
    i = j = diffs = 0
    while i < la and j < lb:
        if a[i] == b[j]:
            i += 1
            j += 1
        else:
            diffs += 1
            if diffs > 1:
                return False
            j += 1
    return True


def _lookup_et_art_token(tok: str) -> Optional[str]:
    """Translate one Estonian/English art token using direct lookup, case stripping, stems, compounds, and edit<=1 match."""
    clean = re.sub(r"[^a-zäöüõ0-9-]", "", tok.lower())
    if not clean:
        return None
    if clean in _ET_TO_EN_ART:
        return _ET_TO_EN_ART[clean]

    # Strip Estonian case suffixes progressively
    candidates = [clean]
    for suf in ("st", "le", "lt", "ga", "na", "ni", "ta", "te", "de", "id", "ks", "se", "s"):
        if clean.endswith(suf) and len(clean) - len(suf) >= 3:
            base = clean[: -len(suf)]
            candidates.append(base)
            for v in ("e", "a", "u", "i"):
                if base.endswith(v) and len(base) > 3:
                    candidates.append(base[:-1])
    for v in ("e", "a", "u", "i"):
        if clean.endswith(v) and len(clean) > 3:
            candidates.append(clean[:-1])
    stemmed = stem_word(clean)
    if stemmed:
        candidates.append(stemmed)

    for c in candidates:
        if c in _ET_TO_EN_ART:
            return _ET_TO_EN_ART[c]

    # Compound word check (e.g. kosmosekoer -> space + dog)
    for k, en in sorted(_ET_TO_EN_ART.items(), key=lambda kv: -len(kv[0])):
        if len(k) >= 4 and clean.startswith(k) and len(clean) > len(k) + 2:
            rest = _lookup_et_art_token(clean[len(k):])
            if rest:
                return f"{en} {rest}"
            return en
        if len(k) >= 4 and clean.endswith(k) and len(clean) > len(k) + 2:
            head = _lookup_et_art_token(clean[: len(clean) - len(k)])
            if head:
                return f"{head} {en}"
            return en

    # Typo tolerance (e.g. kosmasest -> kosmas -> kosmos)
    for c in candidates:
        if len(c) >= 5:
            for k, en in _ET_TO_EN_ART.items():
                if len(k) >= 5 and _levenshtein_le1(c, k):
                    return en
    return None


def _translate_prompt_for_neural(subject: str, match_txt: str, norm: str) -> Tuple[str, str]:
    """Build a vivid English diffusion prompt plus a clean Estonian/English display label."""
    subj_low = subject.lower().strip()
    generic_inputs = ("suvaline kunst", "creative art", "kunst", "art", "midagi", "something", "pilt", "image", "ai", "tehisintellekt", "tehisintellekti", "suvaline")
    if not subj_low or subj_low in generic_inputs or (len(subj_low.split()) <= 1 and "suval" in norm and len(subj_low) < 4):
        title_et, rich_prompt = _RNG.choice(_RANDOM_NEURAL_PROMPTS)
        return rich_prompt, title_et

    working = subj_low
    translated_parts: List[str] = []
    for et_phrase, en_phrase in _ET_PHRASES_TO_EN:
        if et_phrase in working:
            translated_parts.append(en_phrase)
            working = re.sub(rf"\b{re.escape(et_phrase)}\w*", " ", working).strip()

    skip_et_connectives = {"ja", "ning", "või", "koos", "peal", "all", "sees", "kohal", "juures", "keskel"}
    raw_tokens = [t for t in working.split() if t]
    for tok in raw_tokens:
        if tok in skip_et_connectives:
            if tok in ("ja", "ning"):
                translated_parts.append("with")
            elif tok == "peal":
                translated_parts.append("on")
            elif tok == "all":
                translated_parts.append("under")
            elif tok == "sees":
                translated_parts.append("inside")
            elif tok == "kohal":
                translated_parts.append("above")
            elif tok == "koos":
                translated_parts.append("together with")
            continue
        mapped = _lookup_et_art_token(tok)
        if mapped:
            translated_parts.append(mapped)
        else:
            translated_parts.append(tok)

    core = " ".join(p for p in translated_parts if p).strip() or subj_low
    finish = _RNG.choice(_STYLE_FINISHES)
    return f"{core}, {finish}", subject.capitalize()


_POLLINATIONS_COOLDOWN_UNTIL = 0.0


def _fetch_neural_ai_image(en_prompt: str) -> Optional[Tuple[str, str]]:
    """Fetch a generated AI image from Pollinations.ai, store under data/images/, and return local URL."""
    global _POLLINATIONS_COOLDOWN_UNTIL
    now = time.time()
    if now < _POLLINATIONS_COOLDOWN_UNTIL:
        return None

    seed = _RNG.randint(1, 99999999)
    encoded_prompt = urllib.parse.quote(en_prompt[:320], safe="")
    url = f"https://image.pollinations.ai/prompt/{encoded_prompt}?width=512&height=384&nologo=true&seed={seed}"
    headers = {
        "User-Agent": "PlayardGameAI/1.1 (+https://playardgames.com)",
        "Accept": "image/jpeg,image/png,image/*;q=0.8",
    }
    api_key = os.environ.get("POLLINATIONS_API_KEY", "").strip()
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=14) as resp:
            if getattr(resp, "status", 200) != 200:
                return None
            data = resp.read(5 * 1024 * 1024)
    except urllib.error.HTTPError as err:
        if err.code in (402, 429, 503):
            raw_retry = (err.headers.get("Retry-After") if err.headers else None) or "45"
            try:
                retry_s = min(60.0, max(5.0, float(raw_retry)))
            except ValueError:
                retry_s = 45.0
            _POLLINATIONS_COOLDOWN_UNTIL = time.time() + retry_s
        return None
    except Exception:
        return None

    if not data or len(data) < 1500:
        return None
    if data[:3] == b"\xff\xd8\xff":
        ext, fmt = "jpg", "JPG"
    elif data[:8] == b"\x89PNG\r\n\x1a\n":
        ext, fmt = "png", "PNG"
    else:
        return None

    try:
        os.makedirs(_IMAGES_DIR, exist_ok=True)
        fname = f"ai_{int(time.time())}_{secrets.token_hex(4)}.{ext}"
        fpath = os.path.join(_IMAGES_DIR, fname)
        with open(fpath, "wb") as f:
            f.write(data)
        # Keep image cache bounded to _MAX_CACHED_IMAGES newest files
        existing = [
            os.path.join(_IMAGES_DIR, name)
            for name in os.listdir(_IMAGES_DIR)
            if os.path.isfile(os.path.join(_IMAGES_DIR, name))
        ]
        if len(existing) > _MAX_CACHED_IMAGES:
            existing.sort(key=os.path.getmtime)
            for old_path in existing[: len(existing) - _MAX_CACHED_IMAGES]:
                try:
                    os.remove(old_path)
                except OSError:
                    pass
        return f"/ai-api/images/{fname}", fmt
    except OSError:
        return None
