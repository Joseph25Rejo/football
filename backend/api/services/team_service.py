from typing import Any

from ..database import fetch_rows
from ..exceptions import ApiError
from .common import id_placeholders, paginated

TEAM_SORTS = {
    "team": "t.team",
    "matches": "t.matches",
    "possession_share_mean": "t.possession_share_mean",
    "pass_completion_mean": "t.pass_completion_mean",
    "ppda_mean": "t.ppda_mean",
}


def list_teams(
    limit: int,
    offset: int,
    search: str | None,
    sort_by: str,
    sort_order: str,
) -> dict[str, Any]:
    conditions = []
    parameters: list[Any] = []
    if search:
        conditions.append("t.team ILIKE ?")
        parameters.append(f"%{search}%")
    where = f" WHERE {' AND '.join(conditions)}" if conditions else ""
    order = "DESC" if sort_order == "desc" else "ASC"
    base = " FROM mart_team_season t"
    return paginated(
        f"SELECT t.*{base}{where} ORDER BY {TEAM_SORTS[sort_by]} {order} NULLS LAST, t.team_id",
        f"SELECT COUNT(*) AS total{base}{where}",
        tuple(parameters),
        limit,
        offset,
    )


def list_styles() -> list[dict[str, Any]]:
    return fetch_rows(
        "SELECT t.team_id, s.team, s.cluster, s.cluster_label, s.centroid_distance, "
        "s.nearest_teams, s.pc1, s.pc2, s.pc3, s.pc4, s.pc5 "
        "FROM model_team_style s LEFT JOIN mart_team_season t ON t.team = s.team "
        "ORDER BY s.team"
    )


def get_team(team_id: int) -> dict[str, Any]:
    rows = fetch_rows(
        "SELECT t.*, s.cluster, s.cluster_label, s.centroid_distance, "
        "s.nearest_teams, s.pc1, s.pc2, s.pc3, s.pc4, s.pc5 "
        "FROM mart_team_season t LEFT JOIN model_team_style s ON t.team = s.team "
        "WHERE t.team_id = ?",
        (team_id,),
    )
    if not rows:
        raise ApiError(404, "team_not_found", "Team not found")
    return rows[0]


def team_matches(team_id: int, limit: int, offset: int) -> dict[str, Any]:
    get_team(team_id)
    base = (
        " FROM mart_team_match tm JOIN dim_matches m ON tm.match_id = m.match_id "
        "WHERE tm.team_id = ?"
    )
    select = (
        "SELECT tm.*, m.match_date, m.match_week, m.home_team, m.away_team, "
        "m.home_score, m.away_score"
        f"{base} ORDER BY m.match_date DESC, tm.match_id DESC"
    )
    return paginated(select, f"SELECT COUNT(*) AS total{base}", (team_id,), limit, offset)


def compare_teams(team_ids: list[int]) -> dict[str, Any]:
    if len(set(team_ids)) != len(team_ids):
        raise ApiError(422, "duplicate_team_ids", "Team IDs must be unique")
    rows = fetch_rows(
        "SELECT t.*, s.cluster, s.cluster_label, s.centroid_distance, "
        "s.nearest_teams, s.pc1, s.pc2, s.pc3, s.pc4, s.pc5 "
        "FROM mart_team_season t LEFT JOIN model_team_style s ON t.team = s.team "
        f"WHERE t.team_id IN ({id_placeholders(len(team_ids))}) ORDER BY t.team",
        tuple(team_ids),
    )
    found = {row["team_id"] for row in rows}
    missing = [team_id for team_id in team_ids if team_id not in found]
    if missing:
        raise ApiError(404, "teams_not_found", f"Teams not found: {missing}")
    return {"teams": rows}
