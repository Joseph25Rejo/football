from typing import Literal

from fastapi import APIRouter, Path, Query

from ..schemas.common import Page
from ..services import player_service

router = APIRouter(prefix="/players", tags=["players"])
Role = Literal["CB", "FB", "CM", "AM_W", "ST"]
PLAYER_IDS = Query(..., min_length=2, max_length=10)


@router.get("")
def players(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    search: str | None = None,
    team_id: int | None = Query(None, ge=1),
    team: str | None = None,
    role: Role | None = None,
    sort_by: Literal[
        "player_name", "minutes", "matches_played", "shots_p90", "pass_attempts_p90"
    ] = "player_name",
    sort_order: Literal["asc", "desc"] = "asc",
) -> Page:
    return player_service.list_players(
        limit, offset, search, team_id, team, role, sort_by, sort_order
    )


@router.get("/compare")
def compare_players(
    player_ids: list[int] = PLAYER_IDS,
):
    return player_service.compare_players(player_ids)


@router.get("/{player_id}")
def player(player_id: int = Path(..., ge=1)):
    return player_service.get_player(player_id)


@router.get("/{player_id}/matches")
def player_matches(
    player_id: int = Path(..., ge=1),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> Page:
    player_service.get_player(player_id)
    return player_service.player_matches(player_id, limit, offset)
