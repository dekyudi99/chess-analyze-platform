"""Mengambil daftar game terbaru langsung dari API publik Chess.com & Lichess."""
from datetime import datetime
import json
import re
import urllib.error
import urllib.parse
import urllib.request

HEADERS = {
    "User-Agent": "ChessAnalysisStudio/1.0 (https://github.com/chess-analysis-studio)",
}

CHESSCOM_DRAW_RESULTS = {
    "agreed",
    "repetition",
    "stalemate",
    "insufficient",
    "50move",
    "timevsinsufficient",
}


def _http_get_text(url: str, accept: str = "application/json", timeout: int = 12) -> str:
    req = urllib.request.Request(
        url,
        headers={**HEADERS, "Accept": accept},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def _format_tc_display(tc_raw: str) -> str:
    if not tc_raw:
        return "-"
    parts = str(tc_raw).split("+")
    base = parts[0]
    inc = parts[1] if len(parts) > 1 else None
    if base.isdigit():
        sec = int(base)
        if sec >= 60 and sec % 60 == 0 and not inc:
            return f"{sec // 60} mnt"
        if sec >= 60:
            mins = sec // 60
            return f"{mins}+{inc}" if inc else f"{mins} mnt"
        return f"{sec}s+{inc}" if inc else f"{sec}s"
    return str(tc_raw)


def _format_ts(ts_sec: float | int | None) -> str:
    if not ts_sec:
        return ""
    try:
        return datetime.fromtimestamp(ts_sec).strftime("%d %b %Y, %H:%M")
    except Exception:
        return ""


def _extract_pgn_tag(pgn: str, tag: str) -> str:
    if not pgn:
        return ""
    m = re.search(rf'\[{tag}\s+"([^"]*)"\]', pgn)
    return m.group(1) if m else ""


def _chesscom_opening_from_pgn(pgn: str) -> str:
    eco = _extract_pgn_tag(pgn, "ECO")
    eco_url = _extract_pgn_tag(pgn, "ECOUrl")
    if eco_url:
        slug = eco_url.rstrip("/").split("/")[-1]
        # Bersihkan slug URL Chess.com menjadi nama yang rapi
        name = re.sub(r"-\d+\..*$", "", slug).replace("-", " ").strip()
        if name:
            return f"{eco} — {name}" if eco else name
    return eco


def fetch_chesscom_games(username: str, limit: int = 20) -> list[dict]:
    uname = username.strip()
    if not uname:
        raise ValueError("Username Chess.com tidak boleh kosong.")
    encoded = urllib.parse.quote(uname.lower())
    archives_url = f"https://api.chess.com/pub/player/{encoded}/games/archives"

    try:
        archives_raw = _http_get_text(archives_url)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            raise ValueError(f"Username '{uname}' tidak ditemukan di Chess.com.")
        if e.code == 429:
            raise ValueError("Batas permintaan ke Chess.com tercapai. Coba lagi sebentar.")
        raise RuntimeError(f"Gagal menghubungi Chess.com (HTTP {e.code}).")
    except Exception as e:
        raise RuntimeError(f"Gagal terhubung ke Chess.com: {e}")

    archives = json.loads(archives_raw).get("archives", [])
    if not archives:
        return []

    collected = []
    # Ambil maksimal 3 arsip bulan terbaru agar respons tetap cepat
    for archive_url in reversed(archives[-3:]):
        try:
            month_raw = _http_get_text(archive_url)
            games = json.loads(month_raw).get("games", [])
        except Exception:
            continue

        for g in reversed(games):
            if g.get("rules", "chess") != "chess":
                continue
            pgn = g.get("pgn")
            if not pgn:
                continue

            w = g.get("white", {})
            b = g.get("black", {})
            w_name = w.get("username", "White")
            b_name = b.get("username", "Black")
            w_res = w.get("result", "")
            b_res = b.get("result", "")

            if w_res == "win":
                result_str = "1-0"
            elif b_res == "win":
                result_str = "0-1"
            else:
                result_str = "1/2-1/2"

            is_white = w_name.lower() == uname.lower()
            user_color = "white" if is_white else "black"
            user_res = w_res if is_white else b_res
            if user_res == "win":
                outcome = "win"
            elif user_res in CHESSCOM_DRAW_RESULTS:
                outcome = "draw"
            else:
                outcome = "loss"

            collected.append({
                "id": g.get("uuid") or g.get("url") or f"cc-{len(collected)}",
                "platform": "chesscom",
                "white": w_name,
                "black": b_name,
                "white_elo": w.get("rating", "?"),
                "black_elo": b.get("rating", "?"),
                "user_color": user_color,
                "user_outcome": outcome,
                "result": result_str,
                "time_class": g.get("time_class", ""),
                "time_control": _format_tc_display(g.get("time_control", "")),
                "date": _format_ts(g.get("end_time")),
                "opening": _chesscom_opening_from_pgn(pgn),
                "url": g.get("url", ""),
                "pgn": pgn,
            })
            if len(collected) >= limit:
                return collected

    return collected


def fetch_lichess_games(username: str, limit: int = 20) -> list[dict]:
    uname = username.strip()
    if not uname:
        raise ValueError("Username Lichess tidak boleh kosong.")
    encoded = urllib.parse.quote(uname)
    url = (
        f"https://lichess.org/api/games/user/{encoded}"
        f"?max={limit}&pgnInJson=true&opening=true&clocks=true"
    )

    try:
        ndjson_raw = _http_get_text(url, accept="application/x-ndjson")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            raise ValueError(f"Username '{uname}' tidak ditemukan di Lichess.")
        if e.code == 429:
            raise ValueError("Batas permintaan ke Lichess tercapai. Coba lagi sebentar.")
        raise RuntimeError(f"Gagal menghubungi Lichess (HTTP {e.code}).")
    except Exception as e:
        raise RuntimeError(f"Gagal terhubung ke Lichess: {e}")

    collected = []
    for line in ndjson_raw.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            g = json.loads(line)
        except Exception:
            continue

        if g.get("variant", "standard") != "standard":
            continue
        pgn = g.get("pgn")
        if not pgn:
            continue

        players = g.get("players", {})
        pw = players.get("white", {})
        pb = players.get("black", {})
        w_name = (pw.get("user") or {}).get("name") or pw.get("name") or "Anonim"
        b_name = (pb.get("user") or {}).get("name") or pb.get("name") or "Anonim"
        winner = g.get("winner")

        if winner == "white":
            result_str = "1-0"
        elif winner == "black":
            result_str = "0-1"
        else:
            result_str = "1/2-1/2"

        is_white = w_name.lower() == uname.lower()
        user_color = "white" if is_white else "black"
        if not winner:
            outcome = "draw"
        elif winner == user_color:
            outcome = "win"
        else:
            outcome = "loss"

        clk = g.get("clock") or {}
        tc_str = (
            _format_tc_display(f"{clk['initial']}+{clk.get('increment', 0)}")
            if "initial" in clk
            else g.get("speed", "-")
        )
        op = g.get("opening") or {}
        op_str = f"{op['eco']} — {op['name']}" if op.get("name") else ""
        ts_ms = g.get("lastMoveAt") or g.get("createdAt")

        collected.append({
            "id": g.get("id") or f"li-{len(collected)}",
            "platform": "lichess",
            "white": w_name,
            "black": b_name,
            "white_elo": pw.get("rating", "?"),
            "black_elo": pb.get("rating", "?"),
            "user_color": user_color,
            "user_outcome": outcome,
            "result": result_str,
            "time_class": g.get("speed", ""),
            "time_control": tc_str,
            "date": _format_ts(ts_ms / 1000 if ts_ms else None),
            "opening": op_str,
            "url": f"https://lichess.org/{g.get('id', '')}",
            "pgn": pgn,
        })

    return collected


def fetch_player_games(platform: str, username: str, limit: int = 20) -> dict:
    plat = (platform or "chesscom").strip().lower()
    capped = min(40, max(1, limit))
    if plat in ("chesscom", "chess.com"):
        games = fetch_chesscom_games(username, capped)
        plat_key = "chesscom"
    elif plat == "lichess":
        games = fetch_lichess_games(username, capped)
        plat_key = "lichess"
    else:
        raise ValueError("Platform tidak dikenal. Pilih 'chesscom' atau 'lichess'.")

    return {
        "platform": plat_key,
        "username": username.strip(),
        "count": len(games),
        "games": games,
    }
