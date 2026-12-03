import duckdb

DB_PATH = "data/sample/app.duckdb"

con = duckdb.connect(DB_PATH, read_only=True)

print("\n=== PLAYER POSITIONS ===")

print(con.execute("""
    SELECT primary_position, COUNT(*) AS players
    FROM mart_player_season
    GROUP BY primary_position
    ORDER BY players DESC
""").fetchdf().to_string(index=False))


print("\n=== PLAYER ROLES ===")

print(con.execute("""
    SELECT role, COUNT(*) AS players
    FROM mart_player_season
    GROUP BY role
    ORDER BY players DESC
""").fetchdf().to_string(index=False))


print("\n=== TEAM COVERAGE ===")

print(con.execute("""
    SELECT team_id, COUNT(*) AS players
    FROM mart_player_season
    GROUP BY team_id
    ORDER BY players DESC
""").fetchdf().to_string(index=False))


print("\n=== MINUTES DISTRIBUTION ===")

print(con.execute("""
    SELECT
        COUNT(*) AS total_players,
        COUNT(*) FILTER (WHERE minutes >= 900) AS players_900_plus,
        COUNT(*) FILTER (WHERE minutes >= 1500) AS players_1500_plus,
        COUNT(*) FILTER (WHERE minutes >= 2000) AS players_2000_plus,
        MIN(minutes) AS min_minutes,
        MAX(minutes) AS max_minutes,
        AVG(minutes) AS avg_minutes
    FROM mart_player_season
""").fetchdf().to_string(index=False))


print("\n=== LOW MINUTES FLAG ===")

print(con.execute("""
    SELECT low_minutes, COUNT(*) AS players
    FROM mart_player_season
    GROUP BY low_minutes
""").fetchdf().to_string(index=False))


print("\n=== NULL COUNTS FOR IMPORTANT METRICS ===")

metrics = [
    "prog_passes_p90",
    "prog_carries_p90",
    "key_passes_p90",
    "npxg_p90",
    "padj_pressures_p90",
    "padj_tackles_p90",
    "padj_interceptions_p90",
    "recoveries_p90",
    "halfspace_touch_share",
    "wide_touch_share",
    "aerial_win_pct",
    "dribble_success_pct",
]

for metric in metrics:
    result = con.execute(f"""
        SELECT
            COUNT(*) AS total,
            COUNT("{metric}") AS non_null,
            COUNT(*) - COUNT("{metric}") AS nulls
        FROM mart_player_season
    """).fetchone()

    print(f"{metric:30} | Total: {result[0]} | Available: {result[1]} | Missing: {result[2]}")


con.close()