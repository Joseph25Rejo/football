from datetime import date
from typing import Any

from ..database import fetch_rows
from ..exceptions import ApiError
from .common import paginated


def list_matches(
    limit: int,
    offset: int,
    team_id: int | None,
    season_id: int | None,
    date_from: date | None,
    date_to: date | None,
    sort_order: str,
) -> dict[str, Any]:
    conditions = []
    parameters: list[Any] = []
    if team_id is not None:
        conditions.append("(home_team_id = ? OR away_team_id = ?)")
        parameters.extend((team_id, team_id))
    if season_id is not None:
        conditions.append("season_id = ?")
        parameters.append(season_id)
    if date_from is not None:
        conditions.append("CAST(match_date AS DATE) >= ?")
        parameters.append(date_from)
    if date_to is not None:
        conditions.append("CAST(match_date AS DATE) <= ?")
        parameters.append(date_to)
    where = f" WHERE {' AND '.join(conditions)}" if conditions else ""
    order = "DESC" if sort_order == "desc" else "ASC"
    base = " FROM dim_matches"
    return paginated(
        f"SELECT *{base}{where} ORDER BY match_date {order} NULLS LAST, match_id",
        f"SELECT COUNT(*) AS total{base}{where}",
        tuple(parameters),
        limit,
        offset,
    )


def get_match(match_id: int) -> dict[str, Any]:
    rows = fetch_rows("SELECT * FROM dim_matches WHERE match_id = ?", (match_id,))
    if not rows:
        raise ApiError(404, "match_not_found", "Match not found")
    return rows[0]


def match_lineups(match_id: int) -> list[dict[str, Any]]:
    get_match(match_id)
    return fetch_rows(
        "SELECT match_id, team_id, team, player_id, player_name, position, "
        "is_starter, played, minutes, start_minute, end_minute "
        "FROM fact_lineups WHERE match_id = ? "
        "ORDER BY team, is_starter DESC, minutes DESC, player_name",
        (match_id,),
    )
