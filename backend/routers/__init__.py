from fastapi import APIRouter


def create_api_router() -> APIRouter:
    from routers.analysis import router as analysis_router
    from routers.games import router as games_router
    from routers.openings import router as openings_router
    from routers.tts import router as tts_router

    router = APIRouter(prefix="/api")
    router.include_router(analysis_router)
    router.include_router(openings_router)
    router.include_router(games_router)
    router.include_router(tts_router)
    return router
