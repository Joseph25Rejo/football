from typing import Any

from pydantic import BaseModel, Field


class Page(BaseModel):
    items: list[dict[str, Any]]
    total: int
    limit: int
    offset: int


class PlayerIdsRequest(BaseModel):
    player_ids: list[int] = Field(min_length=2, max_length=10)



