"""Read-only DuckDB access and reusable football data preparation helpers."""

from __future__ import annotations

import json
import os
from pathlib import Path

import duckdb
import pandas as pd

from ..clustering.style_model import StyleSpace, build_style_space
from ..config import DATA_DIR, load_config
from ..similarity.feature_matrix import RoleMatrix, build_role_matrix

# The full curated database is built locally and gitignored (~277 MB, mostly raw
# events). The committed app database holds only the marts the app reads, so a
# deployment works without running the pipeline.
FULL_DB_PATH = DATA_DIR / "curated.duckdb"
APP_DB_PATH = DATA_DIR / "sample" / "app.duckdb"

# Resolution order: an explicit override, then the full local database, then the
# committed one. The override lets a deployment point somewhere else, and lets
# the tests exercise the shipped configuration without moving any files.
DB_PATH_ENV_VAR = "FIP_DB_PATH"


def _resolve_db_path() -> Path:
    override = os.environ.get(DB_PATH_ENV_VAR)
    if override:
        return Path(override)
    return FULL_DB_PATH if FULL_DB_PATH.exists() else APP_DB_PATH


DB_PATH = _resolve_db_path()
MANIFEST_PATH = DATA_DIR / "raw" / "manifest.json"


def connection() -> duckdb.DuckDBPyConnection:
    """Open a read-only connection; the caller is responsible for closing it."""
    return duckdb.connect(str(DB_PATH), read_only=True)


def config() -> dict:
    return load_config()


def _table(name: str) -> pd.DataFrame:
    con = connection()
    try:
        return con.execute(f"SELECT * FROM {name}").df()
    finally:
        con.close()


def tables() -> set[str]:
    con = connection()
    try:
        return {row[0] for row in con.execute("SHOW TABLES").fetchall()}
    finally:
        con.close()


def player_season() -> pd.DataFrame:
    return _table("mart_player_season")


def team_season() -> pd.DataFrame:
    return _table("mart_team_season")


def team_match() -> pd.DataFrame:
    return _table("mart_team_match")


def team_style() -> pd.DataFrame:
    return _table("model_team_style")


def matches() -> pd.DataFrame:
    """Fixtures, newest first, with the trailing whitespace StatsBomb ships."""
    frame = _table("dim_matches")
    for column in ("stadium", "referee"):
        if column in frame.columns:
            frame[column] = frame[column].str.strip()
    return frame.sort_values(["match_week", "match_date"]).reset_index(drop=True)


def player_match() -> pd.DataFrame:
    return _table("mart_player_match")


def lineups() -> pd.DataFrame:
    return _table("fact_lineups")


def team_names() -> pd.DataFrame:
    """team_id -> team, the join the player marts need to name a club."""
    return team_season()[["team_id", "team"]]


def _event_count(con: duckdb.DuckDBPyConnection) -> int:
    """Raw event count: read from fact_events locally, or the frozen stat when
    running against the committed app database, which does not ship events."""
    available = {row[0] for row in con.execute("SHOW TABLES").fetchall()}
    if "fact_events" in available:
        return con.execute("SELECT count(*) FROM fact_events").fetchone()[0]
    if "pipeline_stats" in available:
        row = con.execute(
            "SELECT value FROM pipeline_stats WHERE metric = 'events'").fetchone()
        if row:
            return int(row[0])
    return 0


def dataset_summary() -> dict:
    """Coverage figures and the raw-layer download timestamp."""
    con = connection()
    try:
        counts = {
            "matches": con.execute("SELECT count(*) FROM dim_matches").fetchone()[0],
            "events": _event_count(con),
            "players_qualified": con.execute(
                "SELECT count(*) FROM mart_player_season"
            ).fetchone()[0],
            "teams": con.execute("SELECT count(*) FROM mart_team_season").fetchone()[0],
        }
    finally:
        con.close()
    downloaded_at = None
    if MANIFEST_PATH.exists():
        downloaded_at = json.loads(MANIFEST_PATH.read_text(encoding="utf-8")).get("downloaded_at")
    counts["downloaded_at"] = downloaded_at
    return counts


def role_matrix(role: str) -> RoleMatrix:
    """The standardized feature matrix for one role group."""
    cfg = config()
    return build_role_matrix(
        player_season(), role, cfg["role_features"][role],
        cfg["similarity"]["winsorize_lower"], cfg["similarity"]["winsorize_upper"],
    )


def style_space() -> StyleSpace:
    """The fitted PCA style space for teams."""
    cfg = config()["clustering"]
    return build_style_space(team_season(), cfg["pca_variance_target"], cfg["random_state"])


def display_name(row: pd.Series) -> str:
    """Prefer a player's common short name over their full registered name."""
    nickname = row.get("nickname")
    if isinstance(nickname, str) and nickname.strip():
        return nickname
    return row["player_name"]


def players() -> pd.DataFrame:
    """Every qualified player with their club and a readable display name.

    The club join and nickname fallback are prepared here for downstream callers.
    """
    frame = player_season().merge(team_names(), on="team_id", how="left")
    frame["display_name"] = frame.apply(display_name, axis=1)
    return frame


def player_options() -> pd.DataFrame:
    """Selectable players with a readable label, sorted by name."""
    options = players()[
        ["player_id", "player_name", "nickname", "display_name", "role",
         "primary_position", "minutes", "team_id", "team"]
    ].copy()
    options["label"] = options.apply(
        lambda r: f"{r['display_name']}  ·  {r['role']}  ·  {r['minutes']:.0f} min", axis=1
    )
    return options.sort_values("label").reset_index(drop=True)
