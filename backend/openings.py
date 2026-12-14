"""Database Pembukaan Catur Lengkap (3.865 Variasi Resmi Lichess ECO A00-E99) & Opening Tree Explorer."""
import json
import os
import chess

COMPILED_PATH = os.path.join(os.path.dirname(__file__), "openings_compiled.json")

ECO_FALLBACK_NAMES = {
    "A00": "Irregular / Uncommon Opening",
    "B00": "Uncommon King's Pawn Opening",
    "B01": "Scandinavian Defense",
    "B02": "Alekhine's Defense",
    "B06": "Modern Defense",
    "B07": "Pirc Defense",
    "B08": "Pirc Defense: Classical Variation",
    "B09": "Pirc Defense: Austrian Attack",
    "B10": "Caro-Kann Defense",
    "B12": "Caro-Kann Defense",
    "B20": "Sicilian Defense",
    "B30": "Sicilian Defense",
    "B50": "Sicilian Defense",
    "B90": "Sicilian Defense: Najdorf Variation",
    "C00": "French Defense",
    "C20": "King's Pawn Game",
    "C40": "King's Knight Opening",
    "C42": "Petrov's Defense",
    "C50": "Italian Game",
    "C60": "Ruy Lopez",
    "D00": "Queen's Pawn Game",
    "D02": "London System / Queen's Pawn Game",
    "D06": "Queen's Gambit",
    "D10": "Slav Defense",
    "D20": "Queen's Gambit Accepted",
    "D30": "Queen's Gambit Declined",
    "D80": "Grünfeld Defense",
    "E00": "Catalan / Indian Defense",
    "E20": "Nimzo-Indian Defense",
    "E60": "King's Indian Defense",
    "E90": "King's Indian Defense: Classical",
}


def _load_compiled():
    if os.path.exists(COMPILED_PATH):
        with open(COMPILED_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
            return (
                data.get("catalog", []),
                data.get("epd_book", {}),
                data.get("tree", {}),
            )
    return [], {}, {}


CATALOG, EPD_BOOK, OPENING_TREE = _load_compiled()


def _epd_key_from_fen(fen: str) -> str:
    return " ".join(fen.split(" ")[:3])


def _board_epd_key(board: chess.Board) -> str:
    return _epd_key_from_fen(board.fen())


def lookup_opening(board: chess.Board) -> dict[str, str] | None:
    """Cek apakah posisi papan saat ini terdaftar di database 3.865 pembukaan Lichess."""
    return EPD_BOOK.get(_board_epd_key(board))


def get_fallback_opening_name(eco: str) -> str:
    if not eco:
        return ""
    if eco in ECO_FALLBACK_NAMES:
        return f"{eco} — {ECO_FALLBACK_NAMES[eco]}"
    return eco


def get_position_explorer(fen: str) -> dict:
    """Kembalikan nama pembukaan pada FEN saat ini dan daftar kelanjutan langkah buku (continuations) dari posisi tersebut."""
    key = _epd_key_from_fen(fen)
    current = EPD_BOOK.get(key)
    continuations = sorted(
        OPENING_TREE.get(key, []),
        key=lambda x: x.get("count", 0),
        reverse=True,
    )
    return {
        "opening": current,
        "continuations": continuations,
        "total_openings_in_db": len(CATALOG),
    }


def search_openings(query: str = "", eco_prefix: str = "", limit: int = 80) -> dict:
    """Cari daftar pembukaan dari 3.865 katalog berdasarkan nama, kode ECO, atau langkah PGN."""
    q = (query or "").strip().lower()
    ep = (eco_prefix or "").strip().upper()
    matches = []
    for item in CATALOG:
        if ep and not item["eco"].startswith(ep):
            continue
        if q and (
            q not in item["name"].lower()
            and q not in item["eco"].lower()
            and q not in item["pgn"].lower()
        ):
            continue
        matches.append({
            "eco": item["eco"],
            "name": item["name"],
            "pgn": item["pgn"],
            "fen": item.get("fen"),
            "plies": item.get("plies", 0),
        })
        if len(matches) >= limit:
            break
    return {
        "total_catalog": len(CATALOG),
        "count": len(matches),
        "items": matches,
    }
