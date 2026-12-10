from typing import Any

import pandas as pd

from src.app.data import display_name
from src.config import load_config
from src.scouting.diagnosis import role_strength, squad_table, team_metric_standing
from src.scouting.report import club_report_markdown
from src.scouting.targets import role_targets, weakness_targets
from src.similarity.engine import find_similar
from src.similarity.feature_matrix import build_role_matrix

from ..database import fetch_frame, json_safe
from ..exceptions import ApiError
from . import player_service, team_service


def _players() -> pd.DataFrame:
    players = fetch_frame("SELECT * FROM mart_player_season")
    teams = fetch_frame("SELECT team_id, team FROM mart_team_season")
    players = players.merge(teams, on="team_id", how="left")
    players["display_name"] = players.apply(display_name, axis=1)
    return players


def similar_players(
    player_id: int,
    limit: int,
    min_minutes: float,
    min_coverage: float,
    exclude_same_team: bool,
) -> dict[str, Any]:
    players = _players()
    reference = players[players["player_id"] == player_id]
    if reference.empty:
        raise ApiError(404, "player_not_found", "Player not found")
    config = load_config()
    role = reference.iloc[0]["role"]
    matrix = build_role_matrix(
        players,
        role,
        config["role_features"][role],
        config["similarity"]["winsorize_lower"],
        config["similarity"]["winsorize_upper"],
    )
    results = find_similar(
        matrix,
        players,
        player_id,
        top_n=limit,
        min_minutes=min_minutes,
        min_coverage=min_coverage,
        exclude_same_team=exclude_same_team,
    )
    return {"items": json_safe(results.to_dict(orient="records"))}


def team_report(team_id: int) -> dict[str, Any]:
    team = team_service.get_team(team_id)
    players = _players()
    config = load_config()
    team_frame = fetch_frame("SELECT * FROM mart_team_season")
    roles = {item["key"]: item["name"] for item in config["role_groups"]}
    squad = squad_table(players, config, team_id)
    strengths = role_strength(players, config, team_id)
    standing = team_metric_standing(team_frame, config, team["team"])
    report = club_report_markdown(
        team["team"],
        config["dataset"]["season_name"],
        roles,
        squad,
        strengths,
        standing,
        cluster_label=team.get("cluster_label"),
    )
    return {"team_id": team_id, "team": team["team"], "report_markdown": report}


def role_candidates(
    team_id: int, role: str, min_minutes: float, limit: int
) -> dict[str, Any]:
    team_service.get_team(team_id)
    players = _players()
    config = load_config()
    if role not in config["role_features"]:
        raise ApiError(422, "invalid_role", "Unsupported player role")
    candidates, weakest = role_targets(
        players, config, team_id, role, min_minutes=min_minutes, limit=limit
    )
    return {
        "items": json_safe(candidates.to_dict(orient="records")),
        "total": len(candidates),
        "weakest_starter_rating": json_safe(weakest),
    }


def weakness_candidates(
    team_id: int, metric: str, min_minutes: float, limit: int
) -> dict[str, Any]:
    team = team_service.get_team(team_id)
    players = _players()
    config = load_config()
    if metric not in config["team_weakness_targets"]:
        raise ApiError(422, "unsupported_metric", "No candidate mapping exists for this metric")
    candidates = weakness_targets(
        players, config, team_id, metric, min_minutes=min_minutes, limit=limit
    )
    return {
        "team_id": team_id,
        "team": team["team"],
        "metric": metric,
        "items": json_safe(candidates.to_dict(orient="records")),
        "total": len(candidates),
    }


def compare_players(player_ids: list[int]) -> dict[str, Any]:
    return player_service.compare_players(player_ids)


def styles() -> dict[str, Any]:
    return {"items": team_service.list_styles()}
