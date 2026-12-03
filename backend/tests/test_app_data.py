from __future__ import annotations

from src.app import data


def test_committed_app_database_has_required_analytics_tables():
    assert data.APP_DB_PATH.exists(), "run scripts/build_app_db.py"
    con = data.connection()
    try:
        tables = {row[0] for row in con.execute("SHOW TABLES").fetchall()}
        required = {
            "mart_player_season",
            "mart_team_season",
            "mart_team_match",
            "model_team_style",
            "dim_matches",
            "pipeline_stats",
            "fact_lineups",
            "mart_player_match",
        }
        assert required <= tables, f"missing: {sorted(required - tables)}"
        assert con.execute("SELECT count(*) FROM mart_player_season").fetchone()[0] > 0
        assert con.execute("SELECT count(*) FROM model_team_style").fetchone()[0] > 0
        assert con.execute("SELECT count(*) FROM fact_lineups").fetchone()[0] > 0
    finally:
        con.close()


def test_data_helpers_load_tables_and_prepare_player_options():
    assert not data.player_season().empty
    assert not data.matches().empty
    options = data.player_options()
    assert {"player_id", "display_name", "label"} <= set(options.columns)
    assert not options.empty
