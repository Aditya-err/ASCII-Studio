"""Unit and integration tests for ASCII STUDIO."""

from pathlib import Path
import subprocess
import sys

import numpy as np
import pytest

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from config import COLOR_MODES, PALETTES  # noqa: E402
from core.ascii_converter import (  # noqa: E402
    frame_to_ascii_grid,
    get_palette,
    grid_to_plain_text,
    sanitize_palette,
    save_html,
    save_txt,
)
from core.color_engine import render_ansi_frame  # noqa: E402
from core.image_processor import (  # noqa: E402
    compute_target_size,
    is_supported_image,
    load_image,
    resize_frame,
)
from core.video_player import (  # noqa: E402
    get_video_metadata,
    is_supported_video,
    play_video,
)


def test_supported_extensions():
    for ext in [".jpg", ".jpeg", ".png", ".bmp", ".webp"]:
        assert is_supported_image(f"photo{ext}")
    for ext in [".mp4", ".avi", ".mov", ".mkv", ".webm"]:
        assert is_supported_video(f"clip{ext}")
    assert not is_supported_image("notes.txt")
    assert not is_supported_video("photo.png")


def test_aspect_ratio_preservation():
    tw, th = compute_target_size(1920, 1080, preset="standard", char_aspect=0.5)
    assert tw <= 120
    assert th <= 40
    # Expected ratio: th / (tw * 0.5) ~= 1080 / 1920 = 0.5625
    reconstructed_ratio = th / (tw * 0.5)
    assert abs(reconstructed_ratio - (1080 / 1920)) < 0.08


def test_palettes_and_unicode_fallback():
    for name in PALETTES:
        utf_pal = get_palette(name, encoding="utf-8")
        assert len(utf_pal) >= 4
    # Force pure ASCII encoding -> Unicode symbols must be gracefully filtered out
    fallback = sanitize_palette(" .:-∞≈█▓▒░@#", encoding="ascii")
    assert all(ord(ch) < 128 for ch in fallback)
    assert len(fallback) >= 4


def test_all_color_modes_and_palettes():
    sample_img = PROJECT_ROOT / "samples" / "sample_scene.png"
    rgb = load_image(sample_img)
    resized = resize_frame(rgb, 80, 24)

    for pal in PALETTES:
        grid = frame_to_ascii_grid(resized, palette_name=pal, encoding="utf-8")
        assert grid.shape == (24, 80)
        plain = grid_to_plain_text(grid)
        assert len(plain.splitlines()) == 24

        for mode in COLOR_MODES:
            rendered = render_ansi_frame(grid, resized, mode=mode)
            assert len(rendered.splitlines()) == 24
            if mode == "monochrome":
                assert "\x1b[" not in rendered
            else:
                assert "\x1b[38;2;" in rendered


def test_txt_and_html_exports(tmp_path):
    sample_img = PROJECT_ROOT / "samples" / "sample_scene.png"
    rgb = load_image(sample_img)
    resized = resize_frame(rgb, 60, 20)
    grid = frame_to_ascii_grid(resized, palette_name="comprehensive", encoding="utf-8")

    txt_path = save_txt(grid, tmp_path / "out.txt")
    html_path = save_html(grid, resized, tmp_path / "out.html")

    assert txt_path.exists()
    assert len(txt_path.read_text(encoding="utf-8").splitlines()) == 20
    html_content = html_path.read_text(encoding="utf-8")
    assert "<pre>" in html_content and "rgb(" in html_content


def test_video_metadata_and_headless_playback():
    sample_vid = PROJECT_ROOT / "samples" / "sample_animation.mp4"
    meta = get_video_metadata(sample_vid)
    assert meta["frame_count"] >= 24
    assert meta["width"] == 320 and meta["height"] == 180

    summary = play_video(
        sample_vid,
        mode="matrix",
        palette="unicode_blocks",
        preset="compact",
        max_frames=15,
        headless=True,
    )
    assert summary["frames_rendered"] == 15
    assert summary["avg_fps"] > 0


def test_cli_image_render_and_export(tmp_path):
    sample_img = PROJECT_ROOT / "samples" / "sample_scene.png"
    txt_out = tmp_path / "cli_out.txt"
    html_out = tmp_path / "cli_out.html"

    proc = subprocess.run(
        [
            sys.executable,
            str(PROJECT_ROOT / "main.py"),
            "--file",
            str(sample_img),
            "--mode",
            "truecolor",
            "--palette",
            "comprehensive",
            "--preset",
            "compact",
            "--export-txt",
            str(txt_out),
            "--export-html",
            str(html_out),
        ],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    assert proc.returncode == 0, proc.stderr
    assert txt_out.exists()
    assert html_out.exists()
