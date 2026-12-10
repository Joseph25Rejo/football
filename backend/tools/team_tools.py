from typing import Any

from api.database import fetch_frame, json_safe
from api.services import team_service
from src.config import load_config
from src.scouting.diagnosis import role_strength, team_metric_standing


def get_team_profile(team_id: int) -> dict[str, Any]:
    return team_service.get_team(team_id)


def get_club_context(team_id: int) -> dict[str, Any]:
    team = team_service.get_team(team_id)
    players = fetch_frame("SELECT * FROM mart_player_season")
    teams = fetch_frame("SELECT team_id, team FROM mart_team_season")
    players = players.merge(teams, on="team_id", how="left")
    config = load_config()
    strengths = role_strength(players, config, team_id)
    team_frame = fetch_frame("SELECT * FROM mart_team_season")
    standing = team_metric_standing(team_frame, config, team["team"])
    role_strengths = strengths.fillna(
        {"score": None, "best_reserve": None}
    ).to_dict(orient="records")
    for row in role_strengths:
        if row["weakest"] is not None:
            row["weakest"] = row["weakest"].to_dict()

    return {
        "team": team,
        "role_strengths": json_safe(role_strengths),
        "standing": json_safe(standing.to_dict(orient="records")),
    }
