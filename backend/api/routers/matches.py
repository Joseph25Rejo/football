from datetime import date
from typing import Literal

from fastapi import APIRouter, Path, Query

from ..exceptions import ApiError
from ..schemas.common import Page
from ..services import match_service

router = APIRouter(prefix="/matches", tags=["matches"])


@router.get("")
def matches(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    team_id: int | None = Query(None, ge=1),
    season_id: int | None = Query(None, ge=1),
    date_from: date | None = None,
    date_to: date | None = None,
    sort_order: Literal["asc", "desc"] = "desc",
) -> Page:
    if date_from and date_to and date_from > date_to:
        raise ApiError(422, "invalid_date_range", "date_from must not be after date_to")
    return match_service.list_matches(
        limit, offset, team_id, season_id, date_from, date_to, sort_order
    )


@router.get("/{match_id}")
def match(match_id: int = Path(..., ge=1)):
    return match_service.get_match(match_id)


@router.get("/{match_id}/lineups")
def match_lineups(match_id: int = Path(..., ge=1)):
    return {"items": match_service.match_lineups(match_id)}
