from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response

from schemas import TtsRequest
from tts import synthesize_indonesian_speech

router = APIRouter(tags=["tts"])


@router.post("/tts")
async def api_synthesize_tts(req: TtsRequest):
    try:
        wav_bytes = await run_in_threadpool(
            synthesize_indonesian_speech,
            req.text,
            req.speed,
        )
        return Response(
            content=wav_bytes,
            media_type="audio/wav",
            headers={"Cache-Control": "no-store"},
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail=str(exc))
