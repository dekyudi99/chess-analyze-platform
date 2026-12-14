from fastapi import APIRouter

from openings import get_position_explorer, search_openings

router = APIRouter(prefix="/openings", tags=["openings"])


@router.get("/search")
async def api_search_openings(q: str = "", eco: str = "", limit: int = 80):
    return search_openings(query=q, eco_prefix=eco, limit=min(200, max(1, limit)))


@router.get("/explore")
async def api_explore_position(fen: str):
    return get_position_explorer(fen)
