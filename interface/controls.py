"""Non-blocking keyboard controls for terminal video playback."""

import os
import sys

if os.name == "nt":
    import msvcrt
else:
    import select
    import termios
    import tty


class KeyController:
    """Context manager for non-blocking pause, resume, restart, and quit keys."""

    def __init__(self, enabled: bool = True):
        self.enabled = enabled and sys.stdin.isatty()
        self._old_settings = None

    def __enter__(self):
        if self.enabled and os.name != "nt":
            try:
                self._old_settings = termios.tcgetattr(sys.stdin.fileno())
                tty.setcbreak(sys.stdin.fileno())
            except Exception:
                self.enabled = False
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        if self._old_settings is not None and os.name != "nt":
            try:
                termios.tcsetattr(sys.stdin.fileno(), termios.TCSADRAIN, self._old_settings)
            except Exception:
                pass

    def poll_action(self) -> str | None:
        """Return 'pause', 'restart', 'quit', or None without blocking."""
        if not self.enabled:
            return None

        key = self._read_key_nonblocking()
        if key is None:
            return None

        low = key.lower()
        if low in (" ", "p"):
            return "pause"
        if low == "r":
            return "restart"
        if low in ("q", "\x1b"):
            return "quit"
        return None

    def _read_key_nonblocking(self) -> str | None:
        if os.name == "nt":
            if msvcrt.kbhit():
                ch = msvcrt.getwch()
                # Consume extended key prefix if arrow/function key was pressed
                if ch in ("\x00", "\xe0") and msvcrt.kbhit():
                    msvcrt.getwch()
                    return None
                return ch
            return None

        ready, _, _ = select.select([sys.stdin], [], [], 0)
        if ready:
            return sys.stdin.read(1)
        return None
