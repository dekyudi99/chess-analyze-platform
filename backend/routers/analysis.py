import asyncio
import json

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse

from analyzer import analyze_pgn, evaluate_position, play_vs_engine
from config import STOCKFISH_PATH
from schemas import AnalyzeRequest, ExploreRequest, PlayRequest

router = APIRouter(tags=["analysis"])


@router.post("/analyze")
async def analyze(req: AnalyzeRequest):
    try:
        return await run_in_threadpool(
            analyze_pgn, req.pgn, STOCKFISH_PATH, req.depth, req.time_limit
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError:
        raise HTTPException(
            status_code=500,
            detail=f"Stockfish tidak ditemukan di '{STOCKFISH_PATH}'. Set STOCKFISH_PATH.",
        )


@router.post("/analyze/stream")
async def analyze_stream(req: AnalyzeRequest):
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()

    def on_progress(info: dict):
        loop.call_soon_threadsafe(queue.put_nowait, {"type": "progress", **info})

    async def worker():
        try:
            result = await run_in_threadpool(
                analyze_pgn,
                req.pgn,
                STOCKFISH_PATH,
                req.depth,
                req.time_limit,
                on_progress,
            )
            await queue.put({"type": "done", "result": result})
        except ValueError as exc:
            await queue.put({"type": "error", "detail": str(exc)})
        except FileNotFoundError:
            await queue.put({
                "type": "error",
                "detail": f"Stockfish tidak ditemukan di '{STOCKFISH_PATH}'. Set STOCKFISH_PATH.",
            })
        except Exception as exc:
            await queue.put({"type": "error", "detail": str(exc)})

    task = asyncio.create_task(worker())

    async def event_gen():
        try:
            while True:
                item = await queue.get()
                yield f"data: {json.dumps(item, ensure_ascii=False)}\n\n"
                if item.get("type") in ("done", "error"):
                    break
        finally:
            if not task.done():
                task.cancel()

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/explore")
async def explore(req: ExploreRequest):
    try:
        return await run_in_threadpool(
            evaluate_position,
            req.fen,
            STOCKFISH_PATH,
            req.move_uci,
            req.depth,
            req.multipv,
            req.time_limit,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError:
        raise HTTPException(
            status_code=500,
            detail=f"Stockfish tidak ditemukan di '{STOCKFISH_PATH}'. Set STOCKFISH_PATH.",
        )


@router.post("/play")
async def play(req: PlayRequest):
    try:
        return await run_in_threadpool(
            play_vs_engine,
            req.fen,
            STOCKFISH_PATH,
            req.player_move_uci,
            req.elo,
            req.skill_level,
            req.depth,
            req.time_limit,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError:
        raise HTTPException(
            status_code=500,
            detail=f"Stockfish tidak ditemukan di '{STOCKFISH_PATH}'. Set STOCKFISH_PATH.",
        )
