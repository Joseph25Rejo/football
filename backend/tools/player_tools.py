from typing import Any

from api.services.player_service import compare_players as compare_player_service
from api.services.player_service import get_player


def get_player_profile(player_id: int) -> dict[str, Any]:
    return get_player(player_id)


def compare_player_profiles(player_ids: list[int]) -> dict[str, Any]:
    return compare_player_service(player_ids)
