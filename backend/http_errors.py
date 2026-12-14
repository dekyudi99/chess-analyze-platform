from fastapi import HTTPException

from config import STOCKFISH_PATH


def stockfish_http_error(error: Exception) -> HTTPException:
    if isinstance(error, ValueError):
        return HTTPException(status_code=400, detail=str(error))
    if isinstance(error, FileNotFoundError):
        return HTTPException(
            status_code=500,
            detail=f"Stockfish tidak ditemukan di '{STOCKFISH_PATH}'. Set STOCKFISH_PATH.",
        )
    raise error
