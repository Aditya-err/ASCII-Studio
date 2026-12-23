"""Image loading, aspect-ratio resizing, and detail enhancement utilities."""

from pathlib import Path
import shutil
import cv2
import numpy as np
from PIL import Image, ImageOps

from config import DEFAULT_CHAR_ASPECT, RESOLUTION_PRESETS, SUPPORTED_IMAGE_EXTENSIONS


def is_supported_image(path: str | Path) -> bool:
    """Return True if the file extension is a supported image format."""
    return Path(path).suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS


def load_image(path: str | Path) -> np.ndarray:
    """Load an image file as an RGB NumPy array (H, W, 3), respecting EXIF orientation."""
    img_path = Path(path)
    if not img_path.exists() or not img_path.is_file():
        raise FileNotFoundError(f"Image file not found: {img_path}")
    if not is_supported_image(img_path):
        raise ValueError(f"Unsupported image format: {img_path.suffix}")

    with Image.open(img_path) as img:
        img = ImageOps.exif_transpose(img).convert("RGB")
        return np.asarray(img, dtype=np.uint8)


def get_terminal_bounds(reserve_rows: int = 4) -> tuple[int, int]:
    """Return usable terminal (width, height) in character cells."""
    size = shutil.get_terminal_size(fallback=(120, 40))
    width = max(20, size.columns - 2)
    height = max(10, size.lines - reserve_rows)
    return width, height


def compute_target_size(
    orig_width: int,
    orig_height: int,
    preset: str = "auto",
    max_width: int | None = None,
    max_height: int | None = None,
    char_aspect: float = DEFAULT_CHAR_ASPECT,
) -> tuple[int, int]:
    """Compute (target_width, target_height) preserving aspect ratio for terminal cells."""
    if orig_width <= 0 or orig_height <= 0:
        raise ValueError("Source dimensions must be positive.")

    term_w, term_h = get_terminal_bounds()
    if preset in RESOLUTION_PRESETS and RESOLUTION_PRESETS[preset] is not None:
        preset_w, preset_h = RESOLUTION_PRESETS[preset]
        bound_w = max_width or preset_w
        bound_h = max_height or preset_h
    else:
        bound_w = max_width or term_w
        bound_h = max_height or term_h

    # Scale image so neither width nor character-aspect-adjusted height exceeds bounds.
    aspect = orig_height / orig_width
    target_w = bound_w
    target_h = max(1, int(round(target_w * aspect * char_aspect)))

    if target_h > bound_h:
        target_h = bound_h
        target_w = max(1, int(round(target_h / (aspect * char_aspect))))

    return target_w, target_h


def enhance_detail(frame_rgb: np.ndarray, clip_limit: float = 1.6) -> np.ndarray:
    """Apply subtle CLAHE luminance contrast enhancement to preserve facial/object detail."""
    lab = cv2.cvtColor(frame_rgb, cv2.COLOR_RGB2LAB)
    l_chan, a_chan, b_chan = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=clip_limit, tileGridSize=(8, 8))
    l_enhanced = clahe.apply(l_chan)
    merged = cv2.merge((l_enhanced, a_chan, b_chan))
    return cv2.cvtColor(merged, cv2.COLOR_LAB2RGB)


def resize_frame(
    frame_rgb: np.ndarray,
    target_width: int,
    target_height: int,
    apply_detail_boost: bool = True,
) -> np.ndarray:
    """Resize an RGB frame to (target_width, target_height) using area interpolation."""
    if apply_detail_boost and min(frame_rgb.shape[:2]) >= 32:
        frame_rgb = enhance_detail(frame_rgb)
    return cv2.resize(frame_rgb, (target_width, target_height), interpolation=cv2.INTER_AREA)
