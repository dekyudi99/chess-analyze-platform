from pydantic import BaseModel, Field


class AnalyzeRequest(BaseModel):
    pgn: str = Field(min_length=1, max_length=200_000)
    depth: int = Field(default=14, ge=1, le=24)
    time_limit: float = Field(default=0.2, ge=0.05, le=10.0)


class ExploreRequest(BaseModel):
    fen: str = Field(min_length=10, max_length=200)
    move_uci: str | None = None
    depth: int = Field(default=15, ge=1, le=22)
    multipv: int = Field(default=3, ge=1, le=5)
    time_limit: float = Field(default=0.45, ge=0.05, le=3.0)


class PlayRequest(BaseModel):
    fen: str = Field(min_length=10, max_length=200)
    player_move_uci: str | None = None
    elo: int = Field(default=1400, ge=600, le=3500)
    skill_level: int | None = Field(default=None, ge=0, le=20)
    depth: int = Field(default=10, ge=1, le=20)
    time_limit: float = Field(default=0.3, ge=0.05, le=3.0)


class TtsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1500)
    speed: float = Field(default=1.05, ge=0.6, le=1.8)
