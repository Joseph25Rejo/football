# Football Intelligence Platform

[![CI](https://github.com/SamiRadulov/football-intelligence-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/SamiRadulov/football-intelligence-platform/actions/workflows/ci.yml)
[![Python 3.12](https://img.shields.io/badge/python-3.12-blue.svg)](https://www.python.org/downloads/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

Find **stylistically similar players** for recruitment, and group **teams by how they
play** — every result traceable back to the metrics behind it.

Built from **1,313,773 raw match events** (Premier League 2015/16,
[StatsBomb Open Data](https://github.com/statsbomb/open-data)): every pass, carry,
shot, tackle and pressure, each with pitch coordinates.

> **Explicit non-goal:** no match-result, scoreline or betting prediction. Results are
> descriptive. Similarity means two players *do similar things* — not that they are
> equally good, tactically interchangeable, or worth the same fee.

## What it does

| Module | Question it answers |
|---|---|
| **Player Recruitment Similarity** | Who resembles this player, filtered by role and minutes — and *why*, dimension by dimension |
| **Team Playing-Style Classification** | Which teams play alike, grouped into data-driven style clusters with evidence-based labels |
| **Club Scouting** | What a squad is made of, where it is strong or thin, which statistics it is weak at, and which outside players could help, with shortlists and notes |

The similarity engine finds **N'Golo Kanté** comparable to Idrissa Gueye (0.80), Jack Cork and
Mousa Dembélé — the other ball-winning midfielders. Searching for **Mesut Özil**
returns Kevin De Bruyne (0.85), David Silva and Dimitri Payet. The team clusters
describe Leicester's title season as direct, wide and shot-efficient with minimal
possession, having been told nothing about them.

The reusable Python modules provide player and team analysis, match and lineup
data access, and scouting workflows without a presentation-layer dependency.

## Architecture

```mermaid
flowchart LR
    SB[("StatsBomb<br/>Open Data")] --> RAW

    subgraph pipeline [" "]
        direction LR
        RAW["**Raw**<br/>unchanged JSON<br/>+ manifest"]
        STG["**Staging**<br/>Parquet<br/>4 canonical tables"]
        CUR[("**Curated**<br/>DuckDB")]
        FEAT["**Feature marts**<br/>player + team"]
        MODEL["**Models**<br/>similarity<br/>style clusters"]
        RAW --> STG --> CUR --> FEAT --> MODEL
    end

    QC{{"Quality gate<br/>15 hard checks"}} -.blocks.-> CUR
    CFG[/"feature_config.yml<br/>all analytical settings"/] -.reads.-> FEAT
    CFG -.reads.-> MODEL
```

Each layer only reads from the one above and never edits it, so every analytical
result can be traced back to the event it came from. The build **fails** if any hard
quality check breaks, so the marts can never be built from data that violates them.

**Stack:** Python 3.12 · pandas · NumPy · DuckDB + Parquet · scikit-learn ·
pytest + Ruff + GitHub Actions.

## Quick start

```bash
# 1. Create the environment (Python 3.12+)
py -3.12 -m venv .venv
.venv\Scripts\python -m pip install -e ".[dev]"

# 2. Download the raw StatsBomb layer for the configured dataset (PL 2015/16).
#    ~1.2 GB into data\raw\ (gitignored). Use --limit N for a quick sample.
.venv\Scripts\python scripts\download_data.py

# 3. Build the canonical staging layer (Parquet + DuckDB) and run quality checks.
.venv\Scripts\python scripts\build_staging.py

# 4. Build the player feature marts (role-aware per-90 / percentile metrics).
.venv\Scripts\python scripts\build_player_features.py

# 5. Build the team style marts (per-match features, season mean + variability).
.venv\Scripts\python scripts\build_team_features.py

# 6. Fit the team style clusters (use --explore first to review k and centroids).
.venv\Scripts\python scripts\build_team_clusters.py

# 7. Query the similarity engine.
.venv\Scripts\python scripts\find_similar.py "Kante" --top 5

# 8. Run the tests and the similarity validation.
.venv\Scripts\python -m pytest -q
.venv\Scripts\python scripts\validate_similarity.py
```

On macOS or Linux use `.venv/bin/python` instead of `.venv\Scripts\python`.

## Data layers

| Layer | Location | Contents |
|---|---|---|
| Raw | `data/raw/` (gitignored) | Unchanged StatsBomb JSON + `manifest.json` |
| Staging | `data/staging/` (gitignored) | Canonical Parquet: `dim_matches`, `dim_players`, `fact_lineups`, `fact_events` |
| Curated | `data/curated.duckdb` (gitignored) | Canonical tables **and** feature marts in DuckDB |

**Feature marts** (built on the curated layer):

| Mart | Grain | Contents |
|---|---|---|
| `mart_player_match` | player-match | Raw metric counts |
| `mart_player_season` | player | Role-aware per-90, possession-adjusted and percentile features (≥ 600 minutes) |
| `mart_team_match` | team-match | 28 playing-style features |
| `mart_team_season` | team | Season mean, match-to-match standard deviation and league percentile |
| `model_team_style` | team | PCA coordinates, style cluster + label, distance to centroid, nearest teams |

Build steps read raw and write staging/curated; nothing overwrites raw. See
[docs/METRIC_DICTIONARY.md](docs/METRIC_DICTIONARY.md) for metric definitions.

The dataset is defined once in [artifacts/feature_config.yml](artifacts/feature_config.yml); every step reads it from there.

## Data source & attribution

This project uses **StatsBomb Open Data**. See [DATA_SOURCES.md](DATA_SOURCES.md) for attribution and licensing details. Raw data is not redistributed in this repository.

## Reusable Python functionality

`src/app/data.py` provides read-only DuckDB connections, table loaders, player
selection data, role matrices and team style spaces. The similarity, clustering,
feature engineering and scouting modules remain independently usable from Python.
No web framework or chart-rendering dependency is part of this cleanup; the
analytics can be exposed through a future API without changing their calculations.

## Methodology and model documentation

| Document | What it covers |
|---|---|
| [METHODOLOGY.md](METHODOLOGY.md) | How both modules work, and what validates them |
| [docs/MODEL_CARD.md](docs/MODEL_CARD.md) | Player similarity: intended use, evaluation, and where it fails |
| [docs/CLUSTER_CARD.md](docs/CLUSTER_CARD.md) | Team styles: how k was chosen, what each label rests on, and its limits |
| [docs/METRIC_DICTIONARY.md](docs/METRIC_DICTIONARY.md) | Every metric, its denominator, and known source-data quirks |
| [AI_USAGE.md](AI_USAGE.md) | How the project was built with an AI assistant — including what it got wrong |
| [docs/PROJECT_GUIDE.pdf](docs/PROJECT_GUIDE.pdf) | A plain-language walkthrough of the whole build |

In short: features are standardized within role group, similarity is weighted
cosine on those z-scores, candidates are filtered *before* scoring, and every
result is explained by decomposing the weighted feature distance. Team styles are
PCA plus k-means, with k chosen on stability as well as silhouette, and every
cluster label written only after inspecting the centroids.

Both models are **descriptive**. Neither ranks quality, and the platform makes no
match-result predictions.

## License

Code is licensed under the [MIT License](LICENSE). Data is governed by the StatsBomb Open Data user agreement.
