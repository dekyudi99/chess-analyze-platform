import os
import shutil


DEFAULT_STOCKFISH_PATH = os.path.abspath(
    os.path.join(
        os.path.dirname(__file__),
        "..",
        "..",
        "stockfish",
        "stockfish-windows-x86-64-universal.exe",
    )
)


def resolve_stockfish_path() -> str:
    env_path = os.environ.get("STOCKFISH_PATH")
    if env_path:
        return env_path
    if os.path.exists(DEFAULT_STOCKFISH_PATH):
        return DEFAULT_STOCKFISH_PATH
    for candidate in ("/usr/games/stockfish", "/usr/bin/stockfish", "/usr/local/bin/stockfish"):
        if os.path.exists(candidate):
            return candidate
    return shutil.which("stockfish") or "stockfish"


STOCKFISH_PATH = resolve_stockfish_path()
FRONTEND_DIST = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")
)
FRONTEND_LEGACY = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "frontend")
)
