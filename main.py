"""Entrypoint for ASCII STUDIO (interactive TUI or direct CLI execution)."""

import argparse
from pathlib import Path
import sys
import colorama

from config import COLOR_MODES, PALETTES, RESOLUTION_PRESETS
from core.image_processor import is_supported_image
from core.video_player import is_supported_video, play_video
from interface.terminal_ui import (
    StudioSession,
    console,
    render_image_flow,
    run_interactive_ui,
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="ASCII STUDIO - Real-Time Image & Video ASCII Art Player")
    parser.add_argument("--file", type=str, help="Path to an image or video file to render directly")
    parser.add_argument("--mode", choices=list(COLOR_MODES.keys()), default="truecolor", help="Color rendering mode")
    parser.add_argument("--palette", choices=list(PALETTES.keys()), default="comprehensive", help="ASCII character palette")
    parser.add_argument("--preset", choices=list(RESOLUTION_PRESETS.keys()), default="auto", help="Resolution preset")
    parser.add_argument("--export-txt", type=str, default=None, help="Optional TXT output path (for images)")
    parser.add_argument("--export-html", type=str, default=None, help="Optional HTML output path (for images)")
    return parser.parse_args()


def main() -> int:
    # Enable ANSI/VT escape sequences on Windows 10/11 PowerShell & Windows Terminal
    colorama.just_fix_windows_console()
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

    args = parse_args()
    if not args.file:
        run_interactive_ui()
        return 0

    session = StudioSession()
    session.mode = args.mode
    session.palette = args.palette
    session.preset = args.preset

    target = Path(args.file)
    try:
        if is_supported_image(target):
            render_image_flow(
                target,
                session,
                export_txt_path=args.export_txt,
                export_html_path=args.export_html,
                interactive=False,
            )
            return 0
        if is_supported_video(target):
            play_video(
                target,
                mode=session.mode,
                palette=session.palette,
                preset=session.preset,
                custom_rgb=session.custom_rgb,
            )
            return 0
        console.print(f"[bold red]Unsupported file format:[/bold red] {target.suffix}")
        return 1
    except Exception as exc:
        console.print(f"[bold red]Error:[/bold red] {exc}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
