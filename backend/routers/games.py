from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool

from importer import fetch_player_games

router = APIRouter(prefix="/games", tags=["games"])


@router.get("/fetch")
async def api_fetch_games(
    platform: str = "chesscom",
    username: str = "",
    limit: int = 20,
):
    try:
        return await run_in_threadpool(fetch_player_games, platform, username, limit)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
