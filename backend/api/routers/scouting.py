from typing import Literal

from fastapi import APIRouter, Path, Query

from ..schemas.common import PlayerIdsRequest
from ..services import scouting_service

router = APIRouter(prefix="/scouting", tags=["scouting"])
Role = Literal["CB", "FB", "CM", "AM_W", "ST"]


@router.get("/similar/{player_id}")
def similar_players(
    player_id: int,
    limit: int = Query(10, ge=1, le=50),
    min_minutes: float = Query(0, ge=0),
    min_coverage: float = Query(0.7, ge=0, le=1),
    exclude_same_team: bool = False,
):
    return scouting_service.similar_players(
        player_id, limit, min_minutes, min_coverage, exclude_same_team
    )


@router.post("/compare")
def compare_players(request: PlayerIdsRequest):
    return scouting_service.compare_players(request.player_ids)


@router.get("/team-styles")
def team_styles():
    return scouting_service.styles()


@router.get("/teams/{team_id}/report")
def team_report(team_id: int = Path(..., ge=1)):
    return scouting_service.team_report(team_id)


@router.get("/teams/{team_id}/targets/role/{role}")
def role_candidates(
    role: Role,
    team_id: int = Path(..., ge=1),
    min_minutes: float = Query(900, ge=0),
    limit: int = Query(25, ge=1, le=100),
):
    return scouting_service.role_candidates(team_id, role, min_minutes, limit)


@router.get("/teams/{team_id}/targets/weakness/{metric}")
def weakness_candidates(
    metric: str,
    team_id: int = Path(..., ge=1),
    min_minutes: float = Query(900, ge=0),
    limit: int = Query(25, ge=1, le=100),
):
    return scouting_service.weakness_candidates(team_id, metric, min_minutes, limit)
