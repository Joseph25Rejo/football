from __future__ import annotations

from typing import Any

import pandas as pd

from api.database import fetch_frame
from api.services import team_service
from src.app.data import display_name
from src.config import load_config
from src.scouting.targets import role_targets, weakness_targets
from src.similarity.engine import find_similar
from src.similarity.feature_matrix import build_role_matrix


def load_players() -> pd.DataFrame:
    players = fetch_frame("SELECT * FROM mart_player_season")
    teams = fetch_frame("SELECT team_id, team FROM mart_team_season")
    players = players.merge(teams, on="team_id", how="left")
    players["display_name"] = players.apply(display_name, axis=1)
    return players


def role_candidates(
    team_id: int,
    role: str,
    min_minutes: float,
    limit: int,
) -> dict[str, Any]:
    team_service.get_team(team_id)
    candidates, weakest = role_targets(
        load_players(),
        load_config(),
        team_id,
        role,
        min_minutes=min_minutes,
        limit=limit,
    )
    return {
        "items": candidates.to_dict(orient="records"),
        "weakest_starter_rating": float(weakest) if pd.notna(weakest) else None,
    }


def weakness_candidates(
    team_id: int,
    metric: str,
    min_minutes: float,
    limit: int,
) -> dict[str, Any]:
    team = team_service.get_team(team_id)
    candidates = weakness_targets(
        load_players(),
        load_config(),
        team_id,
        metric,
        min_minutes=min_minutes,
        limit=limit,
    )
    return {
        "team": team["team"],
        "items": candidates.to_dict(orient="records"),
    }


def similar_players(
    player_id: int,
    limit: int,
    min_minutes: float,
    min_coverage: float = 0.7,
    exclude_same_team: bool = False,
) -> dict[str, Any]:
    players = load_players()
    reference = players[players["player_id"] == player_id]
    if reference.empty:
        raise KeyError("player_id is not in the player mart")

    role = str(reference.iloc[0]["role"])
    config = load_config()
    matrix = build_role_matrix(
        players,
        role,
        config["role_features"][role],
        config["similarity"]["winsorize_lower"],
        config["similarity"]["winsorize_upper"],
    )
    ranked = find_similar(
        matrix,
        players,
        player_id,
        top_n=limit,
        min_minutes=min_minutes,
        min_coverage=min_coverage,
        exclude_same_team=exclude_same_team,
    )
    return {"items": ranked.to_dict(orient="records"), "role": role}
