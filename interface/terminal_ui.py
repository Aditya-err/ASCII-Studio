"""Rich-powered terminal user interface for ASCII STUDIO."""

from pathlib import Path
import sys
from rich.console import Console
from rich.panel import Panel
from rich.prompt import Prompt, Confirm
from rich.table import Table
from rich import box

from config import (
    APP_NAME,
    APP_VERSION,
    COLOR_MODES,
    DEFAULT_CUSTOM_COLOR,
    PALETTES,
    RESOLUTION_PRESETS,
    SUPPORTED_IMAGE_EXTENSIONS,
    SUPPORTED_VIDEO_EXTENSIONS,
)
from core.ascii_converter import frame_to_ascii_grid, save_html, save_txt
from core.color_engine import render_ansi_frame
from core.image_processor import (
    compute_target_size,
    get_terminal_bounds,
    load_image,
    resize_frame,
)
from core.video_player import get_video_metadata, is_supported_video, play_video
from core.image_processor import is_supported_image

console = Console()
PROJECT_ROOT = Path(__file__).resolve().parent.parent
EXPORTS_DIR = PROJECT_ROOT / "exports"
SAMPLES_DIR = PROJECT_ROOT / "samples"


class StudioSession:
    """Holds active user settings for rendering mode, palette, and resolution."""

    def __init__(self):
        self.mode = "truecolor"
        self.palette = "comprehensive"
        self.preset = "auto"
        self.custom_rgb = DEFAULT_CUSTOM_COLOR


def show_banner() -> None:
    """Display the ASCII STUDIO startup banner."""
    term_w, term_h = get_terminal_bounds()
    banner_text = (
        f"[bold cyan]{APP_NAME}[/bold cyan] [dim]v{APP_VERSION}[/dim]\n"
        "[white]Real-Time Image & Video ASCII Art Player[/white]\n"
        f"[dim]Terminal Size: {term_w}x{term_h} | Images: {', '.join(sorted(SUPPORTED_IMAGE_EXTENSIONS))} | "
        f"Videos: {', '.join(sorted(SUPPORTED_VIDEO_EXTENSIONS))}[/dim]"
    )
    console.print(Panel(banner_text, box=box.DOUBLE, border_style="cyan", padding=(1, 2)))


def show_settings_table(session: StudioSession) -> None:
    """Render current configuration in a compact Rich table."""
    table = Table(title="Current Studio Settings", box=box.ROUNDED, border_style="blue")
    table.add_column("Setting", style="bold cyan")
    table.add_column("Value", style="white")
    table.add_row("Rendering Mode", f"{session.mode} ({COLOR_MODES[session.mode]})")
    table.add_row("ASCII Palette", f"{session.palette} ({len(PALETTES[session.palette])} chars)")
    table.add_row("Resolution Preset", session.preset)
    table.add_row("Custom RGB", str(session.custom_rgb))
    console.print(table)


def render_image_flow(
    file_path: str | Path,
    session: StudioSession,
    export_txt_path: str | Path | None = None,
    export_html_path: str | Path | None = None,
    interactive: bool = True,
) -> None:
    """Load, convert, display, and optionally export a static image."""
    img_rgb = load_image(file_path)
    orig_h, orig_w = img_rgb.shape[:2]
    tw, th = compute_target_size(orig_w, orig_h, preset=session.preset)
    resized = resize_frame(img_rgb, tw, th, apply_detail_boost=True)
    char_grid = frame_to_ascii_grid(resized, palette_name=session.palette)
    ansi_art = render_ansi_frame(char_grid, resized, mode=session.mode, custom_rgb=session.custom_rgb)

    console.print(
        f"\n[bold green]Rendered Image:[/bold green] {Path(file_path).name} "
        f"[dim](Source: {orig_w}x{orig_h} -> ASCII: {tw}x{th} | Mode: {session.mode} | Palette: {session.palette})[/dim]\n"
    )
    sys.stdout.write(ansi_art + "\n")
    sys.stdout.flush()

    stem = Path(file_path).stem
    if export_txt_path:
        saved = save_txt(char_grid, export_txt_path)
        console.print(f"[cyan]Saved TXT:[/cyan] {saved}")
    if export_html_path:
        saved = save_html(char_grid, resized, export_html_path, title=f"{APP_NAME} - {stem}")
        console.print(f"[cyan]Saved HTML:[/cyan] {saved}")

    if interactive:
        if Confirm.ask("\nExport plain ASCII to TXT?", default=False):
            out_txt = EXPORTS_DIR / f"{stem}_{session.palette}.txt"
            save_txt(char_grid, out_txt)
            console.print(f"[green]Exported TXT ->[/green] {out_txt}")
        if Confirm.ask("Export colored artwork to HTML?", default=False):
            out_html = EXPORTS_DIR / f"{stem}_{session.palette}_{session.mode}.html"
            save_html(char_grid, resized, out_html, title=f"{APP_NAME} - {stem}")
            console.print(f"[green]Exported HTML ->[/green] {out_html}")


def play_video_flow(file_path: str | Path, session: StudioSession) -> None:
    """Display video metadata and launch real-time ASCII video playback."""
    meta = get_video_metadata(file_path)
    console.print(
        Panel(
            f"[bold]File:[/bold] {Path(file_path).name}\n"
            f"[bold]Resolution:[/bold] {meta['width']}x{meta['height']} | [bold]FPS:[/bold] {meta['fps']:.2f} | "
            f"[bold]Frames:[/bold] {meta['frame_count']}\n"
            f"[bold]Mode:[/bold] {session.mode} | [bold]Palette:[/bold] {session.palette} | [bold]Preset:[/bold] {session.preset}\n"
            "[dim]Controls during playback: [Space/P] Pause/Resume  [R] Restart  [Q/Esc] Exit[/dim]",
            title="Video Playback Ready",
            border_style="green",
        )
    )
    Prompt.ask("Press Enter to start playback", default="")
    summary = play_video(
        file_path,
        mode=session.mode,
        palette=session.palette,
        preset=session.preset,
        custom_rgb=session.custom_rgb,
    )
    console.print(
        f"[bold green]Playback finished:[/bold green] {summary['frames_rendered']} frames "
        f"at {summary['avg_fps']} avg FPS (source {summary['source_fps']} FPS)."
    )


def configure_settings(session: StudioSession) -> None:
    """Interactive menu for changing mode, palette, preset, and custom RGB."""
    mode_keys = list(COLOR_MODES.keys())
    console.print("\n[bold cyan]Rendering Modes:[/bold cyan]")
    for idx, k in enumerate(mode_keys, 1):
        console.print(f"  {idx}. {k} - {COLOR_MODES[k]}")
    m_choice = Prompt.ask("Select mode number", default=str(mode_keys.index(session.mode) + 1))
    if m_choice.isdigit() and 1 <= int(m_choice) <= len(mode_keys):
        session.mode = mode_keys[int(m_choice) - 1]

    if session.mode == "custom":
        rgb_str = Prompt.ask("Enter custom R,G,B (0-255 each)", default="0,210,255")
        try:
            r, g, b = [max(0, min(255, int(x.strip()))) for x in rgb_str.split(",")]
            session.custom_rgb = (r, g, b)
        except ValueError:
            console.print("[yellow]Invalid RGB format; keeping previous color.[/yellow]")

    pal_keys = list(PALETTES.keys())
    console.print("\n[bold cyan]ASCII Character Palettes:[/bold cyan]")
    for idx, k in enumerate(pal_keys, 1):
        console.print(f"  {idx}. {k} ({len(PALETTES[k])} chars)")
    p_choice = Prompt.ask("Select palette number", default=str(pal_keys.index(session.palette) + 1))
    if p_choice.isdigit() and 1 <= int(p_choice) <= len(pal_keys):
        session.palette = pal_keys[int(p_choice) - 1]

    res_keys = list(RESOLUTION_PRESETS.keys())
    console.print("\n[bold cyan]Resolution Presets:[/bold cyan]")
    for idx, k in enumerate(res_keys, 1):
        console.print(f"  {idx}. {k} ({RESOLUTION_PRESETS[k] or 'Fit Terminal'})")
    r_choice = Prompt.ask("Select preset number", default=str(res_keys.index(session.preset) + 1))
    if r_choice.isdigit() and 1 <= int(r_choice) <= len(res_keys):
        session.preset = res_keys[int(r_choice) - 1]


def run_interactive_ui() -> None:
    """Launch the interactive ASCII STUDIO terminal menu."""
    session = StudioSession()
    show_banner()

    while True:
        console.print("\n[bold white]Main Menu[/bold white]")
        console.print("  [cyan]1.[/cyan] Render Image (JPG, PNG, BMP, WEBP)")
        console.print("  [cyan]2.[/cyan] Play Video (MP4, AVI, MOV, MKV, WEBM)")
        console.print("  [cyan]3.[/cyan] Quick Demo (Sample Image / Video)")
        console.print("  [cyan]4.[/cyan] Configure Settings (Mode, Palette, Resolution)")
        console.print("  [cyan]5.[/cyan] Show Current Settings")
        console.print("  [cyan]6.[/cyan] Exit")

        choice = Prompt.ask("Choose an option", choices=["1", "2", "3", "4", "5", "6"], default="1")

        if choice == "1":
            raw_path = Prompt.ask("Enter image file path").strip().strip('"').strip("'")
            try:
                if not is_supported_image(raw_path):
                    console.print(f"[red]Unsupported image extension:[/red] {Path(raw_path).suffix}")
                else:
                    render_image_flow(raw_path, session, interactive=True)
            except Exception as exc:
                console.print(f"[bold red]Error:[/bold red] {exc}")

        elif choice == "2":
            raw_path = Prompt.ask("Enter video file path").strip().strip('"').strip("'")
            try:
                if not is_supported_video(raw_path):
                    console.print(f"[red]Unsupported video extension:[/red] {Path(raw_path).suffix}")
                else:
                    play_video_flow(raw_path, session)
            except Exception as exc:
                console.print(f"[bold red]Error:[/bold red] {exc}")

        elif choice == "3":
            sample_img = SAMPLES_DIR / "sample_scene.png"
            sample_vid = SAMPLES_DIR / "sample_animation.mp4"
            demo_type = Prompt.ask("Demo type", choices=["image", "video"], default="image")
            try:
                if demo_type == "image" and sample_img.exists():
                    render_image_flow(sample_img, session, interactive=True)
                elif demo_type == "video" and sample_vid.exists():
                    play_video_flow(sample_vid, session)
                else:
                    console.print("[yellow]Sample assets not found in samples/ folder.[/yellow]")
            except Exception as exc:
                console.print(f"[bold red]Error:[/bold red] {exc}")

        elif choice == "4":
            configure_settings(session)

        elif choice == "5":
            show_settings_table(session)

        elif choice == "6":
            console.print("[bold cyan]Thank you for using ASCII STUDIO![/bold cyan]")
            break
