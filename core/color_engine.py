"""ANSI TrueColor and stylized terminal rendering modes."""

import numpy as np

from config import DEFAULT_CUSTOM_COLOR

ANSI_RESET = "\x1b[0m"


def _luminance(frame_rgb: np.ndarray) -> np.ndarray:
    """Compute 0..1 perceptual luminance for each pixel."""
    return (
        0.299 * frame_rgb[:, :, 0].astype(np.float32)
        + 0.587 * frame_rgb[:, :, 1].astype(np.float32)
        + 0.114 * frame_rgb[:, :, 2].astype(np.float32)
    ) / 255.0


def _compute_mode_colors(
    frame_rgb: np.ndarray,
    mode: str,
    custom_rgb: tuple[int, int, int] = DEFAULT_CUSTOM_COLOR,
) -> np.ndarray:
    """Compute an (H, W, 3) uint8 RGB array for the chosen color mode."""
    if mode == "truecolor":
        return frame_rgb

    lum = _luminance(frame_rgb)
    h, w = lum.shape
    out = np.zeros((h, w, 3), dtype=np.uint8)

    if mode == "matrix":
        # Classic green phosphor ramp with bright highlights.
        out[:, :, 0] = np.clip((lum ** 2.2) * 140, 0, 255).astype(np.uint8)
        out[:, :, 1] = np.clip(40 + lum * 215, 0, 255).astype(np.uint8)
        out[:, :, 2] = np.clip((lum ** 2.2) * 110, 0, 255).astype(np.uint8)
        return out

    if mode == "cinematic":
        # Crisp high-contrast white-on-black levels.
        val = np.clip(30 + lum * 225, 0, 255).astype(np.uint8)
        out[:, :, 0] = val
        out[:, :, 1] = val
        out[:, :, 2] = val
        return out

    if mode == "custom":
        cr, cg, cb = custom_rgb
        scale = 0.2 + 0.8 * lum
        out[:, :, 0] = np.clip(cr * scale, 0, 255).astype(np.uint8)
        out[:, :, 1] = np.clip(cg * scale, 0, 255).astype(np.uint8)
        out[:, :, 2] = np.clip(cb * scale, 0, 255).astype(np.uint8)
        return out

    return frame_rgb


def render_ansi_frame(
    char_grid: np.ndarray,
    frame_rgb: np.ndarray,
    mode: str = "truecolor",
    custom_rgb: tuple[int, int, int] = DEFAULT_CUSTOM_COLOR,
) -> str:
    """Render a 2D character grid + RGB frame into an ANSI-colored string."""
    if mode == "monochrome":
        return "\n".join("".join(row) for row in char_grid)

    colors = _compute_mode_colors(frame_rgb, mode=mode, custom_rgb=custom_rgb)
    height, width = char_grid.shape
    lines = []

    if mode == "cinematic":
        bg_prefix = "\x1b[48;2;0;0;0m"
    else:
        bg_prefix = ""

    # Run-length color encoding emits escape sequences only when RGB changes.
    for y in range(height):
        row_chars = char_grid[y]
        row_cols = colors[y]
        parts = [bg_prefix] if bg_prefix else []
        prev_r = prev_g = prev_b = -1
        for x in range(width):
            r = int(row_cols[x, 0])
            g = int(row_cols[x, 1])
            b = int(row_cols[x, 2])
            if r != prev_r or g != prev_g or b != prev_b:
                parts.append(f"\x1b[38;2;{r};{g};{b}m")
                prev_r, prev_g, prev_b = r, g, b
            parts.append(row_chars[x])
        parts.append(ANSI_RESET)
        lines.append("".join(parts))

    return "\n".join(lines)
