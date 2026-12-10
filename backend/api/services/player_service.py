from typing import Any

from ..database import fetch_rows
from ..exceptions import ApiError
from .common import id_placeholders, paginated

PLAYER_SORTS = {
    "player_name": "p.player_name",
    "minutes": "p.minutes",
    "matches_played": "p.matches_played",
    "shots_p90": "p.shots_p90",
    "pass_attempts_p90": "p.pass_attempts_p90",
}


def list_players(
    limit: int,
    offset: int,
    search: str | None,
    team_id: int | None,
    team: str | None,
    role: str | None,
    sort_by: str,
    sort_order: str,
) -> dict[str, Any]:
    conditions = []
    parameters: list[Any] = []
    if search:
        conditions.append("(p.player_name ILIKE ? OR COALESCE(p.nickname, '') ILIKE ?)")
        parameters.extend((f"%{search}%", f"%{search}%"))
    if team_id is not None:
        conditions.append("p.team_id = ?")
        parameters.append(team_id)
    if team:
        conditions.append("t.team ILIKE ?")
        parameters.append(f"%{team}%")
    if role:
        conditions.append("p.role = ?")
        parameters.append(role)
    where = f" WHERE {' AND '.join(conditions)}" if conditions else ""
    order = "DESC" if sort_order == "desc" else "ASC"
    base = (
        "SELECT p.*, t.team FROM mart_player_season p "
        "LEFT JOIN mart_team_season t ON p.team_id = t.team_id"
    )
    return paginated(
        f"{base}{where} ORDER BY {PLAYER_SORTS[sort_by]} {order} NULLS LAST, p.player_id",
        f"SELECT COUNT(*) AS total FROM mart_player_season p "
        f"LEFT JOIN mart_team_season t ON p.team_id = t.team_id{where}",
        tuple(parameters),
        limit,
        offset,
    )


def get_player(player_id: int) -> dict[str, Any]:
    rows = fetch_rows(
        "SELECT p.*, t.team FROM mart_player_season p "
        "LEFT JOIN mart_team_season t ON p.team_id = t.team_id WHERE p.player_id = ?",
        (player_id,),
    )
    if not rows:
        raise ApiError(404, "player_not_found", "Player not found")
    return rows[0]


def player_matches(player_id: int, limit: int, offset: int) -> dict[str, Any]:
    base = (
        " FROM mart_player_match pm "
        "JOIN dim_matches m ON pm.match_id = m.match_id "
        "LEFT JOIN fact_lineups l ON pm.match_id = l.match_id "
        "AND pm.player_id = l.player_id AND pm.team_id = l.team_id "
        "WHERE pm.player_id = ?"
    )
    select = (
        "SELECT pm.*, m.match_date, m.match_week, m.home_team, m.away_team, "
        "m.home_score, m.away_score, l.position, l.minutes, "
        "CASE WHEN pm.team_id = m.home_team_id THEN m.away_team ELSE m.home_team END "
        "AS opponent"
        f"{base} ORDER BY m.match_date DESC, pm.match_id DESC"
    )
    return paginated(
        select,
        f"SELECT COUNT(*) AS total{base}",
        (player_id,),
        limit,
        offset,
    )


def compare_players(player_ids: list[int]) -> dict[str, Any]:
    if len(set(player_ids)) != len(player_ids):
        raise ApiError(422, "duplicate_player_ids", "Player IDs must be unique")
    rows = fetch_rows(
        "SELECT p.*, t.team FROM mart_player_season p "
        "LEFT JOIN mart_team_season t ON p.team_id = t.team_id "
        f"WHERE p.player_id IN ({id_placeholders(len(player_ids))}) "
        "ORDER BY p.player_name",
        tuple(player_ids),
    )
    found = {row["player_id"] for row in rows}
    missing = [player_id for player_id in player_ids if player_id not in found]
    if missing:
        raise ApiError(404, "players_not_found", f"Players not found: {missing}")
    return {"players": rows}
