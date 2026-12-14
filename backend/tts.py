"""
Offline Indonesian Text-to-Speech (TTS) powered by Piper (ONNX).

Converts AI coach commentary and chess notation (SAN, castling, percentages,
eval numbers) into natural spoken Indonesian WAV audio.
"""

from __future__ import annotations

from collections import OrderedDict
import io
import os
import re
import threading
import wave

from piper import PiperVoice
from piper.config import SynthesisConfig

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_PIPER_MODEL_PATH = os.path.join(
    BASE_DIR, "tts_models", "id_ID-news_tts-medium.onnx"
)

_VOICE_LOCK = threading.Lock()
_SYNTH_LOCK = threading.Lock()
_CACHE_LOCK = threading.Lock()

_voice_instance: PiperVoice | None = None
_voice_model_path: str | None = None
_AUDIO_CACHE: OrderedDict[tuple[str, float], bytes] = OrderedDict()
_MAX_CACHE_ITEMS = 120

_PIECE_NAMES = {
    "K": "Raja",
    "Q": "Menteri",
    "R": "Benteng",
    "B": "Gajah",
    "N": "Kuda",
    "♔": "Raja",
    "♕": "Menteri",
    "♖": "Benteng",
    "♗": "Gajah",
    "♘": "Kuda",
    "♚": "Raja",
    "♛": "Menteri",
    "♜": "Benteng",
    "♝": "Gajah",
    "♞": "Kuda",
}

_RANK_WORDS = {
    "1": "satu",
    "2": "dua",
    "3": "tiga",
    "4": "empat",
    "5": "lima",
    "6": "enam",
    "7": "tujuh",
    "8": "delapan",
}

# Cocokkan notasi langkah catur standar (SAN) beserta sufiks skak/skakmat/promosi
_SAN_PATTERN = re.compile(
    r"(?<![A-Za-z0-9_])"
    r"(?:"
    r"([KQRBN♔♕♖♗♘♚♛♜♝♞])([a-h])?([1-8])?(x)?([a-h])([1-8])"
    r"|([a-h])x([a-h])([1-8])"
    r"|([a-h])([1-8])"
    r")"
    r"(?:(=[QRBN]))?"
    r"([+#])?"
    r"([!?]{1,2})?"
    r"(?![A-Za-z0-9_])"
)

_UNICODE_FIGURINE_RE = re.compile(r"([♔♕♖♗♘♚♛♜♝♞])")
_EMOJI_RE = re.compile(
    r"[\U0001F300-\U0001FAFF\u2600-\u27BF\uFE0F\u200D]+"
)


def resolve_piper_model_path() -> str:
    env_path = os.environ.get("PIPER_MODEL_PATH")
    if env_path:
        return env_path
    return DEFAULT_PIPER_MODEL_PATH


def _get_voice() -> PiperVoice:
    global _voice_instance, _voice_model_path
    model_path = resolve_piper_model_path()
    with _VOICE_LOCK:
        if _voice_instance is not None and _voice_model_path == model_path:
            return _voice_instance
        if not os.path.isfile(model_path):
            raise FileNotFoundError(
                f"Model Piper TTS tidak ditemukan di '{model_path}'."
            )
        _voice_instance = PiperVoice.load(model_path)
        _voice_model_path = model_path
        return _voice_instance


def _format_square(file_char: str, rank_char: str) -> str:
    rank_word = _RANK_WORDS.get(rank_char, rank_char)
    return f"{file_char} {rank_word}"


def _replace_san_match(m: re.Match) -> str:
    piece = m.group(1)
    disamb_file = m.group(2)
    disamb_rank = m.group(3)
    piece_capture = m.group(4)
    p_target_file = m.group(5)
    p_target_rank = m.group(6)

    pawn_cap_from = m.group(7)
    pawn_cap_file = m.group(8)
    pawn_cap_rank = m.group(9)

    sq_file = m.group(10)
    sq_rank = m.group(11)

    promo = m.group(12)
    check = m.group(13)

    parts: list[str] = []

    if piece:
        parts.append(_PIECE_NAMES.get(piece, piece))
        if disamb_file and disamb_rank:
            parts.append(f"dari {_format_square(disamb_file, disamb_rank)}")
        elif disamb_file:
            parts.append(f"dari lajur {disamb_file}")
        elif disamb_rank:
            parts.append(f"dari baris {_RANK_WORDS.get(disamb_rank, disamb_rank)}")
        if piece_capture:
            parts.append("makan di")
        else:
            parts.append("ke")
        parts.append(_format_square(p_target_file, p_target_rank))
    elif pawn_cap_from:
        parts.append(f"pion {pawn_cap_from} makan di {_format_square(pawn_cap_file, pawn_cap_rank)}")
    elif sq_file and sq_rank:
        parts.append(_format_square(sq_file, sq_rank))

    if promo:
        promo_piece = _PIECE_NAMES.get(promo.lstrip("="), promo.lstrip("="))
        parts.append(f"promosi jadi {promo_piece}")

    if check == "#":
        parts.append("skakmat")
    elif check == "+":
        parts.append("skak")

    return " ".join(parts)


def normalize_chess_speech(text: str) -> str:
    """Ubah notasi catur, simbol evaluasi, dan angka agar alami diucapkan model TTS."""
    if not text:
        return ""

    s = text.strip()
    # Bersihkan emoji dekoratif (kecuali bidak Unicode yang ditangani tersendiri)
    s = _EMOJI_RE.sub(" ", s)
    # Hindari pengulangan penjelasan kurung saat diucapkan, mis. "Nf6 (menggerakkan Kuda ke f6)"
    s = re.sub(r"\s*\(menggerakkan [^)]+\)", "", s, flags=re.IGNORECASE)

    # Ubah angka langkah catur di awal frasa/kalimat, misal "29. Qd3" atau "14... Rae1"
    s = re.sub(r"(?:(?<=^)|(?<=[\s,(]))(\d+)\.\.\.\s*", r"Langkah \1 hitam, ", s)
    s = re.sub(
        r"(?:(?<=^)|(?<=[\s,(]))(\d+)\.(?=\s*(?:[KQRBN♔♕♖♗♘]|O-O|[a-h][1-8x]))\s*",
        r"Langkah \1, ",
        s,
    )

    # Rokade
    s = re.sub(r"(?<![A-Za-z0-9])O-O-O([+#])?", lambda m: "rokade panjang" + (" skakmat" if m.group(1) == "#" else (" skak" if m.group(1) == "+" else "")), s)
    s = re.sub(r"(?<![A-Za-z0-9])O-O([+#])?", lambda m: "rokade pendek" + (" skakmat" if m.group(1) == "#" else (" skak" if m.group(1) == "+" else "")), s)

    # Normalisasi notasi SAN lengkap
    s = _SAN_PATTERN.sub(_replace_san_match, s)

    # Jika masih ada figurine Unicode tersisa tanpa kotak target
    s = _UNICODE_FIGURINE_RE.sub(lambda m: _PIECE_NAMES.get(m.group(1), "") + " ", s)

    # Persentase dan angka bertanda (contoh: -55.9% -> minus 55 koma 9 persen, +1.4 -> plus 1 koma 4)
    s = re.sub(r"-\s*(\d+(?:[.,]\d+)?)\s*%", r"minus \1 persen", s)
    s = re.sub(r"\+\s*(\d+(?:[.,]\d+)?)\s*%", r"plus \1 persen", s)
    s = re.sub(r"(\d+(?:[.,]\d+)?)\s*%", r"\1 persen", s)
    s = re.sub(r"(?<!\w)-(\d+(?:[.,]\d+)?)", r"minus \1", s)
    s = re.sub(r"(?<!\w)\+(\d+(?:[.,]\d+)?)", r"plus \1", s)

    # Desimal titik -> koma untuk pelafalan Indonesia
    s = re.sub(r"(\d+)\.(\d+)", r"\1 koma \2", s)

    # Bersihkan karakter markdown/simbol berlebih
    s = s.replace("·", ", ").replace("—", ", ").replace("–", ", ")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def synthesize_indonesian_speech(text: str, speed: float = 1.0) -> bytes:
    """Sintesis teks menjadi byte WAV audio Bahasa Indonesia menggunakan Piper TTS."""
    normalized = normalize_chess_speech(text)
    if not normalized:
        raise ValueError("Teks tidak boleh kosong setelah dinormalisasi.")

    clamped_speed = round(max(0.6, min(1.8, float(speed))), 2)
    cache_key = (normalized, clamped_speed)

    with _CACHE_LOCK:
        cached = _AUDIO_CACHE.get(cache_key)
        if cached is not None:
            _AUDIO_CACHE.move_to_end(cache_key)
            return cached

    voice = _get_voice()
    # Pada Piper, length_scale < 1.0 berarti bicara lebih cepat
    length_scale = 1.0 / clamped_speed
    syn_config = SynthesisConfig(length_scale=length_scale)

    buf = io.BytesIO()
    with _SYNTH_LOCK:
        with wave.open(buf, "wb") as wav_file:
            voice.synthesize_wav(normalized, wav_file, syn_config=syn_config)

    wav_bytes = buf.getvalue()

    with _CACHE_LOCK:
        _AUDIO_CACHE[cache_key] = wav_bytes
        if len(_AUDIO_CACHE) > _MAX_CACHE_ITEMS:
            _AUDIO_CACHE.popitem(last=False)

    return wav_bytes
