from typing import Literal

from fastapi import APIRouter, Path, Query

from ..schemas.common import Page
from ..services import team_service

router = APIRouter(prefix="/teams", tags=["teams"])
TEAM_IDS = Query(..., min_length=2, max_length=10)


@router.get("")
def teams(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    search: str | None = None,
    sort_by: Literal[
        "team", "matches", "possession_share_mean", "pass_completion_mean", "ppda_mean"
    ] = "team",
    sort_order: Literal["asc", "desc"] = "asc",
) -> Page:
    return team_service.list_teams(limit, offset, search, sort_by, sort_order)


@router.get("/styles")
def team_styles():
    return {"items": team_service.list_styles()}


@router.get("/compare")
def compare_teams(team_ids: list[int] = TEAM_IDS):
    return team_service.compare_teams(team_ids)


@router.get("/{team_id}")
def team(team_id: int = Path(..., ge=1)):
    return team_service.get_team(team_id)


@router.get("/{team_id}/matches")
def team_matches(
    team_id: int = Path(..., ge=1),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> Page:
    return team_service.team_matches(team_id, limit, offset)
