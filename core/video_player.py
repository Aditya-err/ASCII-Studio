"""Real-time flicker-free terminal video player using OpenCV."""

from pathlib import Path
import sys
import time
import cv2

from config import DEFAULT_CUSTOM_COLOR, SUPPORTED_VIDEO_EXTENSIONS
from core.ascii_converter import frame_to_ascii_grid
from core.color_engine import render_ansi_frame
from core.image_processor import compute_target_size, get_terminal_bounds, resize_frame
from interface.controls import KeyController


def is_supported_video(path: str | Path) -> bool:
    """Return True if the file extension is a supported video format."""
    return Path(path).suffix.lower() in SUPPORTED_VIDEO_EXTENSIONS


def get_video_metadata(path: str | Path) -> dict:
    """Read basic metadata (fps, frame_count, width, height) from a video file."""
    vid_path = Path(path)
    if not vid_path.exists() or not vid_path.is_file():
        raise FileNotFoundError(f"Video file not found: {vid_path}")
    if not is_supported_video(vid_path):
        raise ValueError(f"Unsupported video format: {vid_path.suffix}")

    cap = cv2.VideoCapture(str(vid_path))
    if not cap.isOpened():
        raise RuntimeError(f"Unable to open video file: {vid_path}")

    try:
        fps = cap.get(cv2.CAP_PROP_FPS) or 24.0
        if fps <= 1.0 or fps > 120.0:
            fps = 24.0
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        return {
            "fps": float(fps),
            "frame_count": frame_count,
            "width": width,
            "height": height,
        }
    finally:
        cap.release()


def play_video(
    path: str | Path,
    mode: str = "truecolor",
    palette: str = "comprehensive",
    preset: str = "auto",
    custom_rgb: tuple[int, int, int] = DEFAULT_CUSTOM_COLOR,
    max_frames: int | None = None,
    headless: bool = False,
) -> dict:
    """Play a video as real-time animated ASCII art in the terminal.

    Returns a summary dictionary with frames_rendered, avg_fps, and target_size.
    """
    meta = get_video_metadata(path)
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise RuntimeError(f"Unable to open video: {path}")

    target_fps = meta["fps"]
    frame_duration = 1.0 / target_fps
    frames_rendered = 0
    paused = False
    last_term_size = get_terminal_bounds()
    start_clock = time.perf_counter()

    if not headless:
        # Clear once, hide cursor; subsequent frames only home the cursor (\x1b[H).
        sys.stdout.write("\x1b[2J\x1b[H\x1b[?25l")
        sys.stdout.flush()

    try:
        with KeyController(enabled=not headless) as keys:
            last_rendered_output = ""
            while True:
                if max_frames is not None and frames_rendered >= max_frames:
                    break

                action = keys.poll_action()
                if action == "quit":
                    break
                elif action == "pause":
                    paused = not paused
                elif action == "restart":
                    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                    frames_rendered = 0
                    start_clock = time.perf_counter()
                    paused = False

                if paused:
                    if last_rendered_output and not headless:
                        status = f"\n\x1b[0m[PAUSED] {meta['width']}x{meta['height']} | [Space/P] Resume  [R] Restart  [Q] Quit   "
                        sys.stdout.write("\x1b[H" + last_rendered_output + status)
                        sys.stdout.flush()
                    time.sleep(0.05)
                    continue

                frame_start = time.perf_counter()
                ok, frame_bgr = cap.read()
                if not ok:
                    break

                current_term = get_terminal_bounds(reserve_rows=3)
                if current_term != last_term_size and not headless:
                    sys.stdout.write("\x1b[2J")
                    last_term_size = current_term

                frame_rgb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
                tw, th = compute_target_size(
                    meta["width"] or frame_rgb.shape[1],
                    meta["height"] or frame_rgb.shape[0],
                    preset=preset,
                    max_width=current_term[0] if preset == "auto" else None,
                    max_height=current_term[1] if preset == "auto" else None,
                )
                resized = resize_frame(frame_rgb, tw, th, apply_detail_boost=False)
                char_grid = frame_to_ascii_grid(resized, palette_name=palette)
                ansi_frame = render_ansi_frame(char_grid, resized, mode=mode, custom_rgb=custom_rgb)

                frames_rendered += 1
                elapsed_total = max(1e-6, time.perf_counter() - start_clock)
                actual_fps = frames_rendered / elapsed_total
                last_rendered_output = ansi_frame

                if not headless:
                    status = (
                        f"\n\x1b[0m[PLAYING] {tw}x{th} (src {meta['width']}x{meta['height']}) | "
                        f"FPS: {actual_fps:.1f}/{target_fps:.1f} | Mode: {mode} | "
                        f"[Space/P] Pause [R] Restart [Q] Quit   "
                    )
                    sys.stdout.write("\x1b[H" + ansi_frame + status)
                    sys.stdout.flush()

                # Pacing & lightweight catch-up skip if rendering is slower than video FPS
                render_elapsed = time.perf_counter() - frame_start
                sleep_time = frame_duration - render_elapsed
                if sleep_time > 0 and not headless:
                    time.sleep(sleep_time)
                elif render_elapsed > frame_duration * 1.6 and not headless:
                    cap.grab()  # Skip one frame to stay close to real-time speed

        total_elapsed = max(1e-6, time.perf_counter() - start_clock)
        return {
            "frames_rendered": frames_rendered,
            "avg_fps": round(frames_rendered / total_elapsed, 2),
            "source_fps": round(target_fps, 2),
            "source_resolution": (meta["width"], meta["height"]),
        }
    finally:
        cap.release()
        if not headless:
            sys.stdout.write("\x1b[0m\x1b[?25h\n")
            sys.stdout.flush()
