"""Analisis PGN dengan Stockfish (UCI) lewat python-chess."""
import io
import math
import os
import re

import chess
import chess.engine
import chess.pgn

from openings import get_fallback_opening_name, lookup_opening

MATE_CP = 10000
PIECE_VAL = {
    chess.PAWN: 1,
    chess.KNIGHT: 3,
    chess.BISHOP: 3,
    chess.ROOK: 5,
    chess.QUEEN: 9,
    chess.KING: 0,
}

_SEE_VAL = {
    chess.PAWN: 1,
    chess.KNIGHT: 3,
    chess.BISHOP: 3,
    chess.ROOK: 5,
    chess.QUEEN: 9,
    chess.KING: 99,
}

PIECE_ID_NAME = {
    chess.PAWN: "Pion",
    chess.KNIGHT: "Kuda",
    chess.BISHOP: "Gajah",
    chess.ROOK: "Benteng",
    chess.QUEEN: "Menteri",
    chess.KING: "Raja",
}


def _piece_name_at(board: chess.Board, sq: int | None) -> str:
    if sq is None:
        return "bidak"
    p = board.piece_at(sq)
    return PIECE_ID_NAME.get(p.piece_type, "bidak") if p else "bidak"


def _build_coach_comment(
    label: str,
    san: str,
    mover: chess.Color,
    move: chess.Move,
    board_before: chess.Board,
    board_after: chess.Board,
    best_move: chess.Move | None,
    best_san: str | None,
    next_best: chess.Move | None,
    next_best_san: str | None,
    cp_before: int,
    cp_after: int,
    loss: float,
    opening_str: str | None,
    sac_piece_name: str | None = None,
) -> str:
    """Bangun penjelasan pelatih catur (Coach Commentary) dalam bahasa Indonesia."""
    side_str = "Putih" if mover == chess.WHITE else "Hitam"
    opp_str = "Hitam" if mover == chess.WHITE else "Putih"
    moved_name = _piece_name_at(board_before, move.from_square)
    to_sq_name = chess.square_name(move.to_square)

    captured_piece = board_before.piece_at(move.to_square)
    is_cap = board_before.is_capture(move)
    cap_name = (
        "Pion (En Passant)"
        if board_before.is_en_passant(move)
        else (PIECE_ID_NAME.get(captured_piece.piece_type, "bidak") if captured_piece else None)
    )
    is_chk = board_after.is_check()
    is_mate = board_after.is_checkmate()
    is_castle_k = board_before.is_kingside_castling(move)
    is_castle_q = board_before.is_queenside_castling(move)

    if is_mate:
        return f"Skakmat! Langkah {san} mengunci Raja {opp_str} dan memenangkan permainan."

    # 1. BOOK MOVE
    if label == "book":
        op_title = opening_str.split(" — ", 1)[-1] if opening_str else "pembukaan standar"
        if is_castle_k or is_castle_q:
            return f"Langkah teori pembukaan ({op_title}). Mengamankan Raja lewat rokade dan mengaktifkan Benteng."
        return f"Langkah teori buku dalam {op_title}. Mengembangkan {moved_name} sesuai jalur pembukaan standar."

    # 2. BRILLIANT (!!)
    if label == "brilliant":
        sac_label = sac_piece_name or moved_name
        msg = f"Brilian! {san} menawarkan pengorbanan {sac_label} yang sangat tajam untuk membongkar pertahanan {opp_str}."
        if is_chk:
            msg += f" Sekaligus memberikan tekanan skak langsung ke Raja {opp_str}!"
        elif next_best_san:
            msg += f" Jika lawan merespons dengan {next_best_san}, posisi {side_str} tetap sangat kuat."
        return msg

    # 3. GREAT (!)
    if label == "great":
        if move.promotion:
            return f"Langkah hebat! Mempromosikan Pion di {to_sq_name} menjadi penentu keunggulan {side_str}."
        if is_cap and is_chk:
            return f"Taktik tajam! {san} memakan {cap_name or 'bidak'} lawan sambil memberikan skak langsung."
        if is_cap:
            return f"Langkah hebat! {san} langsung menghukum celah lawan dengan merebut {cap_name or 'materi'} di {to_sq_name}."
        return f"Langkah hebat dan krusial! {san} menjaga momentum serangan serta menguasai petak penting."

    # 4. BEST (★) & GOOD (✓)
    if label in ("best", "good"):
        prefix = "Langkah terbaik mesin." if label == "best" else "Langkah solid."
        if is_castle_k:
            return f"{prefix} Rokade pendek mengamankan Raja {side_str} dan menghubungkan kedua Benteng."
        if is_castle_q:
            return f"{prefix} Rokade panjang membawa Raja ke sisi menteri sekaligus menempatkan Benteng di lajur pusat."
        if is_cap and is_chk:
            return f"{prefix} {san} memakan {cap_name} di {to_sq_name} sambil memberi skak."
        if is_cap:
            return f"{prefix} Pertukaran atau perebutan {cap_name} di {to_sq_name} yang menguntungkan posisi {side_str}."
        if is_chk:
            return f"{prefix} Memberikan skak dengan {moved_name} untuk memaksa Raja {opp_str} bergerak."
        if to_sq_name in ("d4", "d5", "e4", "e5", "c4", "c5"):
            return f"{prefix} Meng menempatkan {moved_name} di {to_sq_name} untuk memperkuat kendali petak pusat."
        if label == "good" and best_san and best_san != san:
            return f"{prefix} Menjaga keseimbangan posisi, meskipun {best_san} sedikit lebih aktif."
        return f"{prefix} Mengaktifkan {moved_name} ke petak {to_sq_name} dengan akurat."

    # 5. INACCURACY / MISTAKE / BLUNDER
    # Analisis alasan kesalahan dan bagaimana lawan menghukumnya
    punish_reason = ""
    if abs(cp_after) >= 9000 and ((mover == chess.WHITE and cp_after < 0) or (mover == chess.BLACK and cp_after > 0)):
        punish_reason = f"Langkah ini membuka celah skakmat paksa bagi {opp_str}"
        if next_best_san:
            punish_reason += f" dimulai dengan {next_best_san}."
        else:
            punish_reason += "."
    elif next_best is not None:
        nb_to_sq = chess.square_name(next_best.to_square)
        if board_after.is_capture(next_best):
            victim_name = _piece_name_at(board_after, next_best.to_square)
            if next_best.to_square == move.to_square:
                punish_reason = f"Menempatkan {moved_name} di petak {to_sq_name} yang langsung dapat dimakan lawan dengan {next_best_san}."
            else:
                punish_reason = f"Meninggalkan {victim_name} di {nb_to_sq} menjadi sasaran empuk bagi balasan {next_best_san}."
        else:
            # Cek apakah balasan lawan memberi skak
            b_copy = board_after.copy(stack=False)
            b_copy.push(next_best)
            if b_copy.is_check():
                punish_reason = f"Membiarkan lawan melancarkan serangan skak berbahaya lewat {next_best_san}."
            else:
                punish_reason = f"Memberi kesempatan lawan mengambil alih inisiatif dengan {next_best_san}."

    best_alt_reason = ""
    if best_move is not None and best_san and best_san != san:
        bm_piece = _piece_name_at(board_before, best_move.from_square)
        bm_to = chess.square_name(best_move.to_square)
        if board_before.is_capture(best_move):
            bm_target = _piece_name_at(board_before, best_move.to_square)
            best_alt_reason = f"Langkah terbaik adalah {best_san} untuk merebut {bm_target} di {bm_to}."
        elif board_before.is_castling(best_move):
            best_alt_reason = f"Langkah terbaik adalah {best_san} untuk mengamankan Raja lewat rokade."
        else:
            best_alt_reason = f"Langkah terbaik yang disarankan adalah {best_san} (menggerakkan {bm_piece} ke {bm_to})."

    if label == "blunder":
        head = f"Blunder fatal (-{round(loss, 1)}% peluang menang)!"
    elif label == "mistake":
        head = f"Kesalahan (-{round(loss, 1)}% peluang menang)."
    elif label == "inaccuracy":
        head = f"Kurang akurat (-{round(loss, 1)}% peluang menang)."
    else:
        head = "Langkah ini kurang optimal."

    parts = [head]
    if punish_reason:
        parts.append(punish_reason)
    if best_alt_reason:
        parts.append(best_alt_reason)
    return " ".join(parts)


def _material(board: chess.Board, color: chess.Color) -> int:
    total = 0
    for pt, val in PIECE_VAL.items():
        if val:
            total += len(board.pieces(pt, color)) * val
    return total


def _non_pawn_material(board: chess.Board, color: chess.Color) -> int:
    total = 0
    for pt in (chess.KNIGHT, chess.BISHOP, chess.ROOK, chess.QUEEN):
        total += len(board.pieces(pt, color)) * PIECE_VAL[pt]
    return total


def _estimate_game_rating(acc: float | None, base_elo: float) -> int | None:
    if acc is None:
        return None
    acc_rating = 400.0 + ((max(0.0, min(100.0, acc)) / 100.0) ** 2.2) * 2400.0
    perf = 0.55 * acc_rating + 0.45 * (base_elo + (acc - 72.0) * 18.0)
    clamped = max(400.0, min(3000.0, perf))
    return int(round(clamped / 50.0) * 50)


def _cheapest_legal_capture_to(board: chess.Board, sq: int) -> chess.Move | None:
    """Cari tangkapan legal termurah milik pihak yang sedang giliran menuju petak `sq`."""
    best_move = None
    best_val = 999
    for att_sq in board.attackers(board.turn, sq):
        p = board.piece_at(att_sq)
        if not p:
            continue
        val = _SEE_VAL[p.piece_type]
        if val >= best_val:
            continue
        promo = None
        if p.piece_type == chess.PAWN and chess.square_rank(sq) in (0, 7):
            promo = chess.QUEEN
        cand = chess.Move(att_sq, sq, promotion=promo)
        if board.is_legal(cand):
            best_val = val
            best_move = cand
    return best_move


def _see_on_square(board: chess.Board, first_capture: chess.Move) -> int:
    """Static Exchange Evaluation (SEE): estimasi keuntungan materi bersih bagi pihak pemulai `first_capture`."""
    if not board.is_capture(first_capture) or not board.is_legal(first_capture):
        return 0
    sq = first_capture.to_square
    b = board.copy(stack=False)
    gains: list[int] = []
    cap: chess.Move | None = first_capture

    for _ in range(16):
        if cap is None:
            break
        if b.is_en_passant(cap):
            target_val = _SEE_VAL[chess.PAWN]
        else:
            target_piece = b.piece_at(sq)
            if target_piece is None:
                break
            target_val = _SEE_VAL[target_piece.piece_type]
        gains.append(target_val)
        b.push(cap)
        cap = _cheapest_legal_capture_to(b, sq)

    if not gains:
        return 0
    d = 0
    for g in reversed(gains[1:]):
        d = max(0, g - d)
    return gains[0] - d


def _is_sacrifice_or_hanging(
    board_before: chess.Board,
    board_after: chess.Board,
    move: chess.Move,
    mover: chess.Color,
) -> str | None:
    """Deteksi apakah langkah benar-benar mengorbankan perwira (>= 2 poin bersih) yang legal dimakan lawan.

    Mengembalikan nama bidak yang dikorbankan (mis. "Gajah", "Menteri") jika ya, atau None jika bukan korban.
    """
    if board_after.is_game_over():
        return None

    captured_piece = board_before.piece_at(move.to_square)
    captured_val = (
        PIECE_VAL[chess.PAWN]
        if board_before.is_en_passant(move)
        else (PIECE_VAL[captured_piece.piece_type] if captured_piece else 0)
    )

    best_sac_name: str | None = None
    best_net_sac = 0

    # Periksa seluruh tangkapan legal lawan pada posisi setelah langkah kita.
    # Ini otomatis menyingkirkan tangkapan ilegal (mis. Raja memakan bidak terjaga,
    # bidak ter-pin, atau tangkapan lain saat lawan sedang terkena skak).
    for reply in board_after.legal_moves:
        if not board_after.is_capture(reply) or board_after.is_en_passant(reply):
            continue
        victim = board_after.piece_at(reply.to_square)
        if victim is None or victim.color != mover:
            continue
        if victim.piece_type not in (chess.KNIGHT, chess.BISHOP, chess.ROOK, chess.QUEEN):
            continue

        # Jika korban bukan bidak yang baru bergerak, pastikan langkah kita bukan sekadar
        # membiarkan bidak yang sudah terperangkap sebelumnya tanpa keterkaitan taktis,
        # yakni: sebelumnya tidak gratis atau baru terbuka oleh langkah ini, atau langkah ini aktif (skak/makan).
        sq = reply.to_square
        if sq != move.to_square:
            opp = not mover
            was_undefended_attacked = (
                board_before.is_attacked_by(opp, sq)
                and not board_before.is_attacked_by(mover, sq)
            )
            if was_undefended_attacked and not board_after.is_check():
                # Tetap boleh jika memang belum bisa diselamatkan? Justru kalau sudah tergantung
                # sebelum langkah, cek apakah perwira lain bergerak meninggalkan pertahanan atau tidak;
                # jika bidak tsb diserang pion/bidak lebih murah sebelumnya, hindari salah label pada langkah pasif.
                if captured_val == 0:
                    continue

        see_opp = _see_on_square(board_after, reply)
        net_sac = see_opp - captured_val
        if net_sac >= 2 and net_sac > best_net_sac:
            best_net_sac = net_sac
            best_sac_name = PIECE_ID_NAME.get(victim.piece_type, "bidak")

    return best_sac_name


def win_percent(cp: float) -> float:
    """Konversi centipawn (sudut pandang pemain) ke peluang menang 0-100 (rumus Lichess)."""
    return 50 + 50 * (2 / (1 + math.exp(-0.00368208 * cp)) - 1)


def accuracy(loss: float) -> float:
    """Akurasi satu langkah dari kehilangan win% (rumus Lichess)."""
    return max(0.0, min(100.0, 103.1668 * math.exp(-0.04354 * loss) - 3.1669))


def classify(loss: float) -> str:
    if loss < 2:
        return "best"
    if loss < 5:
        return "good"
    if loss < 10:
        return "inaccuracy_minor"
    if loss < 20:
        return "inaccuracy"
    if loss < 30:
        return "mistake"
    return "blunder"


def _eval_position(engine, board, limit):
    info = engine.analyse(board, limit)
    cp = info["score"].white().score(mate_score=MATE_CP)
    pv = info.get("pv") or []
    return cp, (pv[0] if pv else None)


def _format_time_control(tc: str) -> str:
    if not tc or tc == "?":
        return "10:00"
    base = tc.split("+")[0]
    if base.isdigit():
        sec = int(base)
        m, s = divmod(sec, 60)
        if m >= 60:
            h, m = divmod(m, 60)
            return f"{h}:{m:02d}:{s:02d}"
        return f"{m}:{s:02d}"
    return tc


def _extract_clock(comment: str) -> str | None:
    if not comment:
        return None
    m = re.search(r"\[%clk\s+([0-9:.]+)\]", comment)
    if not m:
        return None
    clk = m.group(1)
    # Trim leading "0:" if format is 0:09:54.2 -> 09:54
    parts = clk.split(":")
    if len(parts) == 3 and parts[0] in ("0", "00"):
        sec_part = parts[2].split(".")[0]
        return f"{int(parts[1])}:{sec_part}"
    return clk


def analyze_pgn(
    pgn_text: str,
    engine_path: str,
    depth: int = 14,
    time_limit: float | None = 0.25,
    on_progress=None,
):
    game = chess.pgn.read_game(io.StringIO(pgn_text))
    if game is None:
        raise ValueError("PGN tidak valid atau kosong")

    limit = chess.engine.Limit(depth=depth, time=time_limit)
    board = game.board()

    nodes = list(game.mainline())
    if not nodes:
        raise ValueError("PGN tidak berisi langkah")

    total_plies = len(nodes)
    threads = max(1, (os.cpu_count() or 2) - 1)

    with chess.engine.SimpleEngine.popen_uci(engine_path) as engine:
        try:
            engine.configure({"Threads": threads, "Hash": 128})
        except Exception:
            pass

        cp_before, best = _eval_position(engine, board, limit)
        initial_best = {
            "san": board.san(best) if best else None,
            "from_sq": chess.square_name(best.from_square) if best else None,
            "to_sq": chess.square_name(best.to_square) if best else None,
            "piece": board.piece_at(best.from_square).symbol().upper() if (best and board.piece_at(best.from_square)) else None,
        }
        results = []
        totals = {chess.WHITE: [], chess.BLACK: []}
        phase_totals = {
            chess.WHITE: {"opening": [], "middlegame": [], "endgame": []},
            chess.BLACK: {"opening": [], "middlegame": [], "endgame": []},
        }
        counts = {
            "white": {
                "brilliant": 0, "great": 0, "best": 0, "good": 0, "book": 0,
                "inaccuracy_minor": 0, "inaccuracy": 0, "mistake": 0, "blunder": 0,
            },
            "black": {
                "brilliant": 0, "great": 0, "best": 0, "good": 0, "book": 0,
                "inaccuracy_minor": 0, "inaccuracy": 0, "mistake": 0, "blunder": 0,
            },
        }
        prev_loss_by_color = {chess.WHITE: 0.0, chess.BLACK: 0.0}
        in_book = True
        left_opening = False
        entered_endgame = False
        detected_opening = None

        for node in nodes:
            move = node.move
            mover = board.turn
            color_key = "white" if mover == chess.WHITE else "black"
            san = board.san(move)
            best_san = board.san(best) if best else None
            best_uci = best.uci() if best else None
            best_from_sq = chess.square_name(best.from_square) if best else None
            best_to_sq = chess.square_name(best.to_square) if best else None
            best_piece_obj = board.piece_at(best.from_square) if best else None
            best_piece = best_piece_obj.symbol().upper() if best_piece_obj else None
            move_piece_obj = board.piece_at(move.from_square)
            move_piece = move_piece_obj.symbol().upper() if move_piece_obj else None
            move_uci = move.uci()
            clk = _extract_clock(node.comment)

            board_before = board.copy(stack=False)
            fen_before = board.fen()
            board.push(move)

            # Cek apakah posisi setelah langkah ini ada di Database Buku Pembukaan (hingga ply 20)
            op_match = lookup_opening(board) if len(results) < 20 else None
            if op_match and (in_book or len(results) < 12):
                detected_opening = op_match
                is_book_move = True
            else:
                in_book = False
                is_book_move = False

            if board.is_game_over():
                cp_after = {
                    "1-0": MATE_CP,
                    "0-1": -MATE_CP,
                }.get(board.result(), 0)
                next_best = None
            else:
                cp_after, next_best = _eval_position(engine, board, limit)

            sign = 1 if mover == chess.WHITE else -1
            wp_before = win_percent(sign * cp_before)
            wp_after = win_percent(sign * cp_after)
            loss = max(0.0, wp_before - wp_after)
            opp_prev_loss = prev_loss_by_color[not mover]

            is_top_choice = (best == move) or (loss < 1.5)
            is_brilliant_choice = (best == move) or (loss < 1.0)
            sac_piece_name = _is_sacrifice_or_hanging(board_before, board, move, mover)

            if is_book_move and loss < 8.0:
                label = "book"
                loss = 0.0
            elif (
                is_brilliant_choice
                and sac_piece_name is not None
                and wp_after >= 55.0
                and wp_before <= 86.0
            ):
                label = "brilliant"
            elif is_top_choice and (
                opp_prev_loss >= 14.0
                or (board.is_check() and board_before.is_capture(move) and wp_after >= 55)
                or (move.promotion is not None and wp_after >= 60)
            ):
                label = "great"
            elif best == move:
                label = "best"
            else:
                label = classify(loss)

            prev_loss_by_color[mover] = loss
            counts[color_key][label] += 1
            move_acc = accuracy(loss)
            totals[mover].append(move_acc)

            # Klasifikasi Fase Permainan (Opening / Middlegame / Endgame)
            w_np = _non_pawn_material(board, chess.WHITE)
            b_np = _non_pawn_material(board, chess.BLACK)
            if w_np + b_np <= 24 or (w_np <= 13 and b_np <= 13):
                entered_endgame = True

            if entered_endgame:
                move_phase = "endgame"
            elif not left_opening and (is_book_move or (len(results) < 14 and (w_np + b_np) >= 52)):
                move_phase = "opening"
            else:
                left_opening = True
                move_phase = "middlegame"

            phase_totals[mover][move_phase].append(move_acc)

            next_best_san = board.san(next_best) if (next_best and not board.is_game_over()) else None
            next_best_from_sq = chess.square_name(next_best.from_square) if next_best else None
            next_best_to_sq = chess.square_name(next_best.to_square) if next_best else None
            next_best_piece_obj = board.piece_at(next_best.from_square) if next_best else None
            next_best_piece = next_best_piece_obj.symbol().upper() if next_best_piece_obj else None

            current_op_str = (
                f"{detected_opening['eco']} — {detected_opening['name']}"
                if detected_opening
                else None
            )

            coach_comment = _build_coach_comment(
                label=label,
                san=san,
                mover=mover,
                move=move,
                board_before=board_before,
                board_after=board,
                best_move=best,
                best_san=best_san,
                next_best=next_best,
                next_best_san=next_best_san,
                cp_before=cp_before,
                cp_after=cp_after,
                loss=loss,
                opening_str=current_op_str,
                sac_piece_name=sac_piece_name,
            )

            best_after_fen = None
            if best is not None and best in board_before.legal_moves:
                b_best = board_before.copy(stack=False)
                b_best.push(best)
                best_after_fen = b_best.fen()

            results.append({
                "ply": len(results) + 1,
                "move_number": (len(results) // 2) + 1,
                "color": color_key,
                "san": san,
                "uci": move_uci,
                "piece": move_piece,
                "from_sq": chess.square_name(move.from_square),
                "to_sq": chess.square_name(move.to_square),
                "fen_before": fen_before,
                "fen": board.fen(),
                "best_after_fen": best_after_fen,
                "eval_before_cp": cp_before,
                "eval_cp": cp_after,
                "best_move": best_san,
                "best_uci": best_uci,
                "best_from_sq": best_from_sq,
                "best_to_sq": best_to_sq,
                "best_piece": best_piece,
                "next_best_move": next_best_san,
                "next_best_from_sq": next_best_from_sq,
                "next_best_to_sq": next_best_to_sq,
                "next_best_piece": next_best_piece,
                "loss": round(loss, 2),
                "label": label,
                "phase": move_phase,
                "clock": clk,
                "opening": current_op_str,
                "comment": coach_comment,
            })
            if on_progress:
                on_progress({
                    "ply": len(results),
                    "total": total_plies,
                    "san": san,
                    "move_number": (len(results) - 1) // 2 + 1,
                    "color": color_key,
                })
            cp_before, best = cp_after, next_best

    def avg(xs):
        return round(sum(xs) / len(xs), 1) if xs else None

    tc_raw = game.headers.get("TimeControl", "600")
    initial_clock = _format_time_control(tc_raw)
    header_eco = game.headers.get("ECO", "")
    final_eco = detected_opening["eco"] if detected_opening else header_eco
    final_opening_name = (
        f"{detected_opening['eco']} — {detected_opening['name']}"
        if detected_opening
        else get_fallback_opening_name(header_eco)
    )

    white_hdr = game.headers.get("White", "").strip()
    black_hdr = game.headers.get("Black", "").strip()
    white_name = "Putih" if white_hdr in ("", "?") else white_hdr
    black_name = "Hitam" if black_hdr in ("", "?") else black_hdr
    result_str = game.headers.get("Result", "*")
    raw_term = game.headers.get("Termination", "").strip()

    # Tentukan pemenang berdasarkan header Result atau posisi akhir di papan
    if result_str == "1-0":
        winner = "white"
    elif result_str == "0-1":
        winner = "black"
    elif result_str in ("1/2-1/2", "1/2"):
        winner = "draw"
        result_str = "1/2-1/2"
    elif board.is_checkmate():
        winner = "black" if board.turn == chess.WHITE else "white"
        result_str = "1-0" if winner == "white" else "0-1"
    elif board.is_game_over():
        winner = "draw"
        result_str = "1/2-1/2"
    else:
        winner = "unknown"

    # Normalisasi alasan akhir permainan ke Bahasa Indonesia
    term_lower = raw_term.lower()
    if board.is_checkmate() or "checkmate" in term_lower or "skakmat" in term_lower:
        result_reason = "Skakmat"
    elif "resign" in term_lower or "menyerah" in term_lower:
        result_reason = "Lawan Menyerah"
    elif "time" in term_lower or "waktu" in term_lower or "forfeit" in term_lower:
        result_reason = "Kehabisan Waktu"
    elif "abandon" in term_lower or "ditinggal" in term_lower:
        result_reason = "Pertandingan Ditinggalkan"
    elif board.is_stalemate() or "stalemate" in term_lower:
        result_reason = "Stalemate (Remis)"
    elif "repetition" in term_lower or "pengulangan" in term_lower:
        result_reason = "Pengulangan Posisi 3 Kali"
    elif "insufficient" in term_lower or board.is_insufficient_material():
        result_reason = "Materi Tidak Mencukupi"
    elif "agreement" in term_lower or "agreed" in term_lower or "sepakat" in term_lower:
        result_reason = "Kesepakatan Seri"
    elif raw_term and term_lower not in ("normal", "?", "*"):
        result_reason = raw_term
    elif winner == "draw":
        result_reason = "Pertandingan Seri"
    elif winner in ("white", "black"):
        result_reason = "Selesai"
    else:
        result_reason = "Belum Selesai"

    if winner == "white":
        result_summary = f"{white_name} Menang ({result_reason})"
    elif winner == "black":
        result_summary = f"{black_name} Menang ({result_reason})"
    elif winner == "draw":
        result_summary = f"Seri ({result_reason})"
    else:
        result_summary = "Permainan Belum Selesai (*)"

    w_elo_hdr = game.headers.get("WhiteElo", "?")
    b_elo_hdr = game.headers.get("BlackElo", "?")
    numeric_elos = [int(x) for x in (w_elo_hdr, b_elo_hdr) if str(x).isdigit()]
    base_elo = (sum(numeric_elos) / len(numeric_elos)) if numeric_elos else 1200.0

    white_acc = avg(totals[chess.WHITE])
    black_acc = avg(totals[chess.BLACK])

    return {
        "white": white_name,
        "black": black_name,
        "white_elo": w_elo_hdr,
        "black_elo": b_elo_hdr,
        "result": result_str,
        "winner": winner,
        "result_reason": result_reason,
        "result_summary": result_summary,
        "event": game.headers.get("Event", "Live Chess"),
        "site": game.headers.get("Site", "Chess.com"),
        "date": game.headers.get("Date", ""),
        "eco": final_eco,
        "opening_name": final_opening_name,
        "termination": raw_term,
        "time_control": tc_raw,
        "initial_clock": initial_clock,
        "link": game.headers.get("Link", ""),
        "accuracy": {
            "white": white_acc,
            "black": black_acc,
        },
        "phase_accuracy": {
            "white": {p: avg(phase_totals[chess.WHITE][p]) for p in ("opening", "middlegame", "endgame")},
            "black": {p: avg(phase_totals[chess.BLACK][p]) for p in ("opening", "middlegame", "endgame")},
        },
        "game_rating": {
            "white": _estimate_game_rating(white_acc, base_elo),
            "black": _estimate_game_rating(black_acc, base_elo),
        },
        "counts": counts,
        "initial_best": initial_best,
        "moves": results,
    }


def evaluate_position(
    fen: str,
    engine_path: str,
    move_uci: str | None = None,
    depth: int = 15,
    multipv: int = 3,
    time_limit: float = 0.45,
) -> dict:
    """Evaluasi satu posisi FEN (opsional setelah menjalankan move_uci) dan kembalikan Top-N variasi Stockfish."""
    try:
        board = chess.Board(fen)
    except ValueError as e:
        raise ValueError(f"FEN tidak valid: {e}")

    played_info = None
    if move_uci:
        try:
            mv = chess.Move.from_uci(move_uci)
        except ValueError:
            raise ValueError(f"Format langkah UCI tidak valid: {move_uci}")
        if mv not in board.legal_moves:
            # Cek promosi otomatis ke Menteri jika user tidak menyertakan huruf promosi
            promo_mv = chess.Move.from_uci(move_uci + "q") if len(move_uci) == 4 else None
            if promo_mv and promo_mv in board.legal_moves:
                mv = promo_mv
            else:
                raise ValueError(f"Langkah '{move_uci}' tidak legal pada posisi ini.")

        played_san = board.san(mv)
        played_info = {
            "san": played_san,
            "uci": mv.uci(),
            "from_sq": chess.square_name(mv.from_square),
            "to_sq": chess.square_name(mv.to_square),
        }
        board.push(mv)

    legal_moves = [
        {
            "uci": m.uci(),
            "from_sq": chess.square_name(m.from_square),
            "to_sq": chess.square_name(m.to_square),
            "san": board.san(m),
            "promotion": chess.piece_symbol(m.promotion) if m.promotion else None,
        }
        for m in board.legal_moves
    ]

    op_match = lookup_opening(board)
    opening_str = f"{op_match['eco']} — {op_match['name']}" if op_match else None

    if board.is_game_over():
        res = board.result()
        cp = {"1-0": MATE_CP, "0-1": -MATE_CP}.get(res, 0)
        return {
            "fen": board.fen(),
            "turn": "white" if board.turn == chess.WHITE else "black",
            "is_check": board.is_check(),
            "is_game_over": True,
            "result": res,
            "played": played_info,
            "eval_cp": cp,
            "mate_in": None,
            "opening": opening_str,
            "lines": [],
            "legal_moves": [],
        }

    threads = max(1, (os.cpu_count() or 2) - 1)
    lines = []
    top_cp = 0
    top_mate = None

    with chess.engine.SimpleEngine.popen_uci(engine_path) as engine:
        try:
            engine.configure({"Threads": threads, "Hash": 128})
        except Exception:
            pass

        limit = chess.engine.Limit(depth=depth, time=time_limit)
        raw_infos = engine.analyse(board, limit, multipv=min(5, max(1, multipv)))
        infos = raw_infos if isinstance(raw_infos, list) else [raw_infos]

        for idx, info in enumerate(infos):
            score_white = info["score"].white()
            cp = score_white.score(mate_score=MATE_CP)
            mate_in = score_white.mate()
            pv = info.get("pv") or []

            pv_sans = []
            b_tmp = board.copy(stack=False)
            for pm in pv[:7]:
                if pm in b_tmp.legal_moves:
                    pv_sans.append(b_tmp.san(pm))
                    b_tmp.push(pm)
                else:
                    break

            first_mv = pv[0] if pv else None
            first_piece_obj = board.piece_at(first_mv.from_square) if first_mv else None
            if idx == 0:
                top_cp = cp
                top_mate = mate_in

            lines.append({
                "rank": idx + 1,
                "eval_cp": cp,
                "mate_in": mate_in,
                "depth": info.get("depth", depth),
                "first_san": pv_sans[0] if pv_sans else None,
                "first_uci": first_mv.uci() if first_mv else None,
                "first_from_sq": chess.square_name(first_mv.from_square) if first_mv else None,
                "first_to_sq": chess.square_name(first_mv.to_square) if first_mv else None,
                "first_piece": first_piece_obj.symbol().upper() if first_piece_obj else None,
                "pv_san": pv_sans,
            })

    return {
        "fen": board.fen(),
        "turn": "white" if board.turn == chess.WHITE else "black",
        "is_check": board.is_check(),
        "is_game_over": False,
        "result": None,
        "played": played_info,
        "eval_cp": top_cp,
        "mate_in": top_mate,
        "opening": opening_str,
        "lines": lines,
        "legal_moves": legal_moves,
    }


def _game_over_reason(board: chess.Board) -> str:
    if board.is_checkmate():
        winner = "Putih" if board.turn == chess.BLACK else "Hitam"
        return f"Skakmat! {winner} menang."
    if board.is_stalemate():
        return "Remis (Stalemate — tidak ada langkah legal)."
    if board.is_insufficient_material():
        return "Remis (Materi tidak mencukupi untuk skakmat)."
    if board.can_claim_threefold_repetition() or board.is_repetition(3):
        return "Remis (Pengulangan posisi 3 kali)."
    if board.is_fifty_moves():
        return "Remis (Aturan 50 langkah)."
    return "Permainan selesai."


def play_vs_engine(
    fen: str,
    engine_path: str,
    player_move_uci: str | None = None,
    elo: int = 1400,
    skill_level: int | None = None,
    depth: int = 10,
    time_limit: float = 0.3,
) -> dict:
    """Proses langkah pemain (jika ada) dan jalankan balasan Stockfish dengan tingkat kesulitan tertentu."""
    try:
        board = chess.Board(fen)
    except ValueError as e:
        raise ValueError(f"FEN tidak valid: {e}")

    player_move_info = None
    fen_after_player = board.fen()

    if player_move_uci:
        try:
            mv = chess.Move.from_uci(player_move_uci)
        except ValueError:
            raise ValueError(f"Format langkah UCI tidak valid: {player_move_uci}")
        if mv not in board.legal_moves:
            promo_mv = chess.Move.from_uci(player_move_uci + "q") if len(player_move_uci) == 4 else None
            if promo_mv and promo_mv in board.legal_moves:
                mv = promo_mv
            else:
                raise ValueError(f"Langkah '{player_move_uci}' tidak legal pada posisi ini.")

        player_san = board.san(mv)
        player_move_info = {
            "san": player_san,
            "uci": mv.uci(),
            "from_sq": chess.square_name(mv.from_square),
            "to_sq": chess.square_name(mv.to_square),
            "color": "white" if board.turn == chess.WHITE else "black",
        }
        board.push(mv)
        fen_after_player = board.fen()

    if board.is_game_over():
        res = board.result()
        cp = {"1-0": MATE_CP, "0-1": -MATE_CP}.get(res, 0)
        return {
            "fen": board.fen(),
            "fen_after_player": fen_after_player,
            "turn": "white" if board.turn == chess.WHITE else "black",
            "is_check": board.is_check(),
            "is_game_over": True,
            "result": res,
            "termination_reason": _game_over_reason(board),
            "player_move": player_move_info,
            "ai_move": None,
            "eval_cp": cp,
            "legal_moves": [],
        }

    threads = max(1, (os.cpu_count() or 2) - 1)
    ai_move_info = None
    eval_cp = 0

    with chess.engine.SimpleEngine.popen_uci(engine_path) as engine:
        try:
            cfg: dict = {"Threads": threads, "Hash": 128}
            if elo >= 3000:
                cfg["UCI_LimitStrength"] = False
                cfg["Skill Level"] = 20
            elif elo >= 1320 and skill_level is None:
                cfg["UCI_LimitStrength"] = True
                cfg["UCI_Elo"] = min(3190, max(1320, int(elo)))
            else:
                cfg["UCI_LimitStrength"] = False
                lvl = 3 if skill_level is None else min(20, max(0, int(skill_level)))
                cfg["Skill Level"] = lvl
            engine.configure(cfg)
        except Exception:
            pass

        limit = chess.engine.Limit(depth=depth, time=time_limit)
        play_res = engine.play(board, limit)
        ai_mv = play_res.move
        if ai_mv and ai_mv in board.legal_moves:
            ai_san = board.san(ai_mv)
            ai_move_info = {
                "san": ai_san,
                "uci": ai_mv.uci(),
                "from_sq": chess.square_name(ai_mv.from_square),
                "to_sq": chess.square_name(ai_mv.to_square),
                "color": "white" if board.turn == chess.WHITE else "black",
            }
            board.push(ai_mv)

        if board.is_game_over():
            res = board.result()
            eval_cp = {"1-0": MATE_CP, "0-1": -MATE_CP}.get(res, 0)
        else:
            # Reset limit strength sejenak untuk evaluasi objektif bar evaluasi
            try:
                engine.configure({"UCI_LimitStrength": False, "Skill Level": 20})
            except Exception:
                pass
            eval_info = engine.analyse(board, chess.engine.Limit(depth=10, time=0.12))
            eval_cp = eval_info["score"].white().score(mate_score=MATE_CP)

    legal_moves = (
        []
        if board.is_game_over()
        else [
            {
                "uci": m.uci(),
                "from_sq": chess.square_name(m.from_square),
                "to_sq": chess.square_name(m.to_square),
                "san": board.san(m),
                "promotion": chess.piece_symbol(m.promotion) if m.promotion else None,
            }
            for m in board.legal_moves
        ]
    )

    return {
        "fen": board.fen(),
        "fen_after_player": fen_after_player,
        "turn": "white" if board.turn == chess.WHITE else "black",
        "is_check": board.is_check(),
        "is_game_over": board.is_game_over(),
        "result": board.result() if board.is_game_over() else "*",
        "termination_reason": _game_over_reason(board) if board.is_game_over() else None,
        "player_move": player_move_info,
        "ai_move": ai_move_info,
        "eval_cp": eval_cp,
        "legal_moves": legal_moves,
    }
