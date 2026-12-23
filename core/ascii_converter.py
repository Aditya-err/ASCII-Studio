"""Vectorized ASCII character mapping and TXT/HTML export utilities."""

from html import escape
from pathlib import Path
import sys
import numpy as np

from config import FALLBACK_PALETTE, PALETTES


def sanitize_palette(palette_str: str, encoding: str | None = None) -> str:
    """Filter out characters unsupported by the active terminal encoding, with safe fallback."""
    target_enc = encoding or getattr(sys.stdout, "encoding", None) or "utf-8"
    supported = []
    for ch in palette_str:
        try:
            ch.encode(target_enc)
            supported.append(ch)
        except (UnicodeEncodeError, LookupError):
            continue

    if len(supported) >= 4:
        return "".join(supported)
    return FALLBACK_PALETTE


def get_palette(name: str = "comprehensive", encoding: str | None = None) -> str:
    """Return a terminal-compatible character ramp for the given palette name."""
    raw = PALETTES.get(name, PALETTES["comprehensive"])
    return sanitize_palette(raw, encoding=encoding)


def frame_to_ascii_grid(
    frame_rgb: np.ndarray,
    palette_name: str = "comprehensive",
    invert: bool = False,
    gamma: float = 1.0,
    encoding: str | None = None,
) -> np.ndarray:
    """Map an RGB array (H, W, 3) to a 2D NumPy array of ASCII/Unicode characters (H, W)."""
    ramp = get_palette(palette_name, encoding=encoding)
    ramp_arr = np.array(list(ramp), dtype="<U1")

    # Perceptual luminance (Rec. 601)
    r = frame_rgb[:, :, 0].astype(np.float32)
    g = frame_rgb[:, :, 1].astype(np.float32)
    b = frame_rgb[:, :, 2].astype(np.float32)
    luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0

    if gamma != 1.0:
        luminance = np.power(np.clip(luminance, 0.0, 1.0), gamma)
    if invert:
        luminance = 1.0 - luminance

    indices = np.clip((luminance * (len(ramp_arr) - 1)).astype(np.int32), 0, len(ramp_arr) - 1)
    return ramp_arr[indices]


def grid_to_plain_text(char_grid: np.ndarray) -> str:
    """Join a 2D character array into newline-separated plain text."""
    return "\n".join("".join(row) for row in char_grid)


def save_txt(char_grid: np.ndarray, output_path: str | Path) -> Path:
    """Save plain ASCII artwork to a UTF-8 TXT file."""
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(grid_to_plain_text(char_grid), encoding="utf-8")
    return out


def save_html(
    char_grid: np.ndarray,
    frame_rgb: np.ndarray,
    output_path: str | Path,
    title: str = "ASCII STUDIO Artwork",
) -> Path:
    """Export colored ASCII artwork as a standalone dark-themed HTML file."""
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    height, width = char_grid.shape
    lines = []
    for y in range(height):
        row_parts = []
        prev_color = None
        run_chars = []
        for x in range(width):
            rgb = (int(frame_rgb[y, x, 0]), int(frame_rgb[y, x, 1]), int(frame_rgb[y, x, 2]))
            ch = escape(char_grid[y, x])
            if rgb == prev_color:
                run_chars.append(ch)
            else:
                if run_chars and prev_color is not None:
                    r, g, b = prev_color
                    row_parts.append(f'<span style="color:rgb({r},{g},{b})">{"".join(run_chars)}</span>')
                prev_color = rgb
                run_chars = [ch]
        if run_chars and prev_color is not None:
            r, g, b = prev_color
            row_parts.append(f'<span style="color:rgb({r},{g},{b})">{"".join(run_chars)}</span>')
        lines.append("".join(row_parts))

    html_doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{escape(title)}</title>
<style>
  body {{
    background-color: #090b0f;
    margin: 0;
    padding: 20px;
    display: flex;
    justify-content: center;
  }}
  pre {{
    font-family: 'Cascadia Mono', 'Consolas', 'Courier New', monospace;
    font-size: 9px;
    line-height: 1.05;
    letter-spacing: 0.5px;
    margin: 0;
  }}
</style>
</head>
<body>
<pre>{chr(10).join(lines)}</pre>
</body>
</html>
"""
    out.write_text(html_doc, encoding="utf-8")
    return out
