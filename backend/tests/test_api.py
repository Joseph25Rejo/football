from __future__ import annotations

import shutil

import duckdb
import pytest
from fastapi.testclient import TestClient

from api import database
from api.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    source = database.PROJECT_ROOT / "data" / "sample" / "app.duckdb"
    db_path = tmp_path / "api.duckdb"
    shutil.copyfile(source, db_path)
    monkeypatch.setenv("FIP_DB_PATH", str(db_path))
    monkeypatch.setenv("FIP_SCOUTING_DB", str(tmp_path / "scouting.duckdb"))
    with TestClient(app) as test_client:
        yield test_client


def test_health_readiness_and_overview(client):
    assert client.get("/api/v1/health").json() == {"status": "ok"}
    assert client.get("/api/v1/health/ready").json() == {"status": "ready"}
    stats = client.get("/api/v1/overview").json()
    assert stats == {
        "matches": 380,
        "qualified_players": 344,
        "teams": 20,
        "events": 1_313_773,
    }


def test_player_listing_profile_matches_and_comparison(client):
    response = client.get("/api/v1/players", params={"limit": 1})
    page = response.json()
    assert response.status_code == 200
    assert page["total"] == 344
    assert len(page["items"]) == 1
    first = page["items"][0]
    next_page = client.get(
        "/api/v1/players", params={"limit": 1, "offset": 1}
    ).json()
    assert next_page["offset"] == 1
    assert next_page["items"][0]["player_id"] != first["player_id"]
    filtered = client.get(
        "/api/v1/players",
        params={"team_id": first["team_id"], "role": first["role"], "limit": 100},
    ).json()
    assert filtered["items"]
    assert all(
        item["team_id"] == first["team_id"] and item["role"] == first["role"]
        for item in filtered["items"]
    )
    profile = client.get(f"/api/v1/players/{first['player_id']}").json()
    assert profile["player_id"] == first["player_id"]
    assert "pct_shots_p90" in profile

    searched = client.get(
        "/api/v1/players", params={"search": first["player_name"], "limit": 100}
    ).json()
    assert any(item["player_id"] == first["player_id"] for item in searched["items"])

    matches = client.get(f"/api/v1/players/{first['player_id']}/matches").json()
    assert matches["total"] > 0
    assert {"match_date", "opponent", "minutes"} <= set(matches["items"][0])

    ids = [
        item["player_id"]
        for item in client.get("/api/v1/players", params={"limit": 2}).json()["items"]
    ]
    compared = client.get("/api/v1/players/compare", params=[("player_ids", i) for i in ids])
    assert compared.status_code == 200
    assert len(compared.json()["players"]) == 2


def test_team_listing_profile_matches_styles_and_comparison(client):
    page = client.get("/api/v1/teams", params={"limit": 2}).json()
    assert page["total"] == 20
    team = page["items"][0]
    profile = client.get(f"/api/v1/teams/{team['team_id']}").json()
    assert profile["team_id"] == team["team_id"]
    assert profile["cluster_label"]
    history = client.get(f"/api/v1/teams/{team['team_id']}/matches").json()
    assert history["total"] > 0
    assert {"opponent", "home_score", "away_score"} <= set(history["items"][0])
    styles = client.get("/api/v1/teams/styles").json()["items"]
    assert len(styles) == 20
    assert client.get("/api/v1/scouting/team-styles").json()["items"] == styles
    compared = client.get(
        "/api/v1/teams/compare",
        params=[("team_ids", item["team_id"]) for item in page["items"]],
    )
    assert len(compared.json()["teams"]) == 2


def test_match_listing_details_and_lineups(client):
    page = client.get("/api/v1/matches", params={"limit": 1}).json()
    assert page["total"] == 380
    match = page["items"][0]
    detail = client.get(f"/api/v1/matches/{match['match_id']}").json()
    assert detail["match_id"] == match["match_id"]
    lineups = client.get(f"/api/v1/matches/{match['match_id']}/lineups").json()["items"]
    assert lineups
    assert {"player_name", "position", "is_starter", "minutes"} <= set(lineups[0])

    filtered = client.get(
        "/api/v1/matches",
        params={"team_id": match["home_team_id"], "season_id": match["season_id"]},
    ).json()
    assert all(
        item["home_team_id"] == match["home_team_id"]
        or item["away_team_id"] == match["home_team_id"]
        for item in filtered["items"]
    )


def test_scouting_similarity_comparison_targets_and_club_report(client):
    players = client.get("/api/v1/players", params={"limit": 2}).json()["items"]
    player_ids = [player["player_id"] for player in players]
    similar = client.get(
        f"/api/v1/scouting/similar/{player_ids[0]}",
        params={"limit": 3, "min_coverage": 0},
    )
    assert similar.status_code == 200
    assert all(item["player_id"] != player_ids[0] for item in similar.json()["items"])

    compared = client.post(
        "/api/v1/scouting/compare", json={"player_ids": player_ids}
    )
    assert compared.status_code == 200
    assert len(compared.json()["players"]) == 2

    team = client.get("/api/v1/teams", params={"limit": 1}).json()["items"][0]
    candidates = client.get(
        f"/api/v1/scouting/teams/{team['team_id']}/targets/role/CM",
        params={"limit": 2, "min_minutes": 0},
    )
    assert candidates.status_code == 200
    assert "weakest_starter_rating" in candidates.json()
    weakness = client.get(
        f"/api/v1/scouting/teams/{team['team_id']}/targets/weakness/shots_per_100_passes",
        params={"limit": 2, "min_minutes": 0},
    )
    assert weakness.status_code == 200
    assert weakness.json()["metric"] == "shots_per_100_passes"

    report = client.get(f"/api/v1/scouting/teams/{team['team_id']}/report")
    assert report.status_code == 200
    assert team["team"] in report.json()["report_markdown"]


def test_validation_missing_records_and_consistent_errors(client):
    assert client.get("/api/v1/players", params={"limit": 0}).status_code == 422
    assert client.get("/api/v1/players", params={"sort_by": "not_a_column"}).status_code == 422
    assert client.get(
        "/api/v1/matches",
        params={"date_from": "2016-01-01", "date_to": "2015-01-01"},
    ).json()["error"]["code"] == "invalid_date_range"
    missing = client.get("/api/v1/players/999999")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "player_not_found"
    assert client.get("/api/v1/teams/0").status_code == 422


def test_readiness_and_database_errors_do_not_leak_paths(tmp_path, monkeypatch):
    missing_path = tmp_path / "missing.duckdb"
    monkeypatch.setenv("FIP_DB_PATH", str(missing_path))
    with TestClient(app) as test_client:
        response = test_client.get("/api/v1/health/ready")
    assert response.status_code == 503
    assert str(missing_path) not in response.text

    empty_db = tmp_path / "empty.duckdb"
    conn = duckdb.connect(str(empty_db))
    conn.close()
    monkeypatch.setenv("FIP_DB_PATH", str(empty_db))
    with TestClient(app) as test_client:
        response = test_client.get("/api/v1/health/ready")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "database_not_ready"


def test_connection_closes_after_query_exception(tmp_path, monkeypatch):
    class Connection:
        closed = False

        def close(self):
            self.closed = True

    connection = Connection()
    db_path = tmp_path / "unused.duckdb"
    db_path.touch()
    monkeypatch.setenv("FIP_DB_PATH", str(db_path))
    monkeypatch.setattr(database.duckdb, "connect", lambda *_args, **_kwargs: connection)
    with pytest.raises(RuntimeError), database.get_connection():
        raise RuntimeError("test failure")
    assert connection.closed
