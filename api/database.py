
import math
import os
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

import duckdb
import pandas as pd

# Project root = parent directory of api/
PROJECT_ROOT = Path(__file__).resolve().parent.parent


def get_database_path() -> Path:
    """Resolve the DuckDB database file."""

    # 1. Environment variable override
    env_path = os.getenv("FIP_DB_PATH")

    if env_path:
        path = Path(env_path)
        if not path.is_absolute():
            path = PROJECT_ROOT / path

        if not path.exists():
            raise FileNotFoundError(
                f"Database specified by FIP_DB_PATH not found: {path}"
            )

        return path

    # 2. Curated database
    curated_path = PROJECT_ROOT / "data" / "curated.duckdb"

    if curated_path.exists():
        return curated_path

    # 3. Sample database fallback
    sample_path = PROJECT_ROOT / "data" / "sample" / "app.duckdb"

    if sample_path.exists():
        return sample_path

    raise FileNotFoundError(
        "No DuckDB database found. Set FIP_DB_PATH or provide "
        "data/curated.duckdb or data/sample/app.duckdb."
    )


@contextmanager
def get_connection() -> Iterator[duckdb.DuckDBPyConnection]:
    """Create a read-only DuckDB connection and always close it."""

    connection = duckdb.connect(
        str(get_database_path()),
        read_only=True
    )

    try:
        yield connection
    finally:
        connection.close()


def json_safe(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, dict):
        return {key: json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [json_safe(item) for item in value]
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if hasattr(value, "item"):
        return json_safe(value.item())
    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass
    return value


def fetch_rows(sql: str, parameters: tuple[Any, ...] | list[Any] = ()) -> list[dict[str, Any]]:
    """Run a parameterized query and return JSON-safe rows."""
    with get_connection() as conn:
        cursor = conn.execute(sql, list(parameters))
        columns = [column[0] for column in cursor.description]
        return [
            {column: json_safe(value) for column, value in zip(columns, row, strict=True)}
            for row in cursor.fetchall()
        ]


def fetch_frame(sql: str, parameters: tuple[Any, ...] | list[Any] = ()) -> pd.DataFrame:
    """Run a parameterized query and return a DataFrame for existing analytics."""
    with get_connection() as conn:
        return conn.execute(sql, list(parameters)).df()


def list_tables() -> list[str]:
    with get_connection() as conn:
        rows = conn.execute("SHOW TABLES").fetchall()
        return [row[0] for row in rows]


def get_database_stats() -> dict:
    with get_connection() as conn:
        matches = conn.execute(
            "SELECT COUNT(*) FROM dim_matches"
        ).fetchone()[0]

        players = conn.execute(
            "SELECT COUNT(*) FROM mart_player_season"
        ).fetchone()[0]

        teams = conn.execute(
            "SELECT COUNT(*) FROM mart_team_season"
        ).fetchone()[0]

        events = conn.execute(
            "SELECT value FROM pipeline_stats WHERE metric = 'events'"
        ).fetchone()[0]

        return {
            "matches": matches,
            "qualified_players": players,
            "teams": teams,
            "events": events,
        }

REQUIRED_TABLES = {
    "dim_matches",
    "fact_lineups",
    "mart_player_match",
    "mart_player_season",
    "mart_team_match",
    "mart_team_season",
    "model_team_style",
    "pipeline_stats",
}


def check_required_tables() -> list[str]:
    existing_tables = set(list_tables())
    missing_tables = REQUIRED_TABLES - existing_tables

    return sorted(missing_tables)
