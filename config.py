"""Configuration constants, palettes, and color modes for ASCII STUDIO."""

APP_NAME = "ASCII STUDIO"
APP_VERSION = "1.0.0"

SUPPORTED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
SUPPORTED_VIDEO_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".webm"}

# Terminal characters are typically ~2x taller than wide.
DEFAULT_CHAR_ASPECT = 0.50

# Comprehensive character-density ramps ordered from darkest/sparsest to brightest/densest.
PALETTES = {
    "comprehensive": (
        " .'`^,:;~-_+*=<>!ilI/\\|()1{}[]rcvunxzjftLCJUYXZO0Qoakbdpqwm"
        "∞≈≠±×÷√∑∆○●◇◆□■░▒▓▄▀▌▐*#%@&$"
    ),
    "ascii_detailed": (
        " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$"
    ),
    "unicode_blocks": " ·∘○◇░▒▓◆■▄▀▌▐█",
    "math_symbols": " .:-=+*÷×±≈≠√∑∆∞@#",
    "classic": " .:-=+*#%@",
}

# Pure-ASCII fallback ramp when terminal encoding cannot render Unicode characters.
FALLBACK_PALETTE = " .:-=+*#%@"

COLOR_MODES = {
    "truecolor": "Original Image (24-bit TrueColor)",
    "monochrome": "Monochrome ASCII",
    "matrix": "Green Matrix Style",
    "cinematic": "White-on-Black Cinematic",
    "custom": "Custom Terminal Color",
}

RESOLUTION_PRESETS = {
    "auto": None,
    "compact": (80, 28),
    "standard": (120, 40),
    "hd": (160, 52),
    "ultra": (220, 70),
}

DEFAULT_CUSTOM_COLOR = (0, 210, 255)  # Cyan
