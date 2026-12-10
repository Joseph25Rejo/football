# Evidence-Grounded Football Scouting: A Role-Aware Similarity, Team-Style Clustering and LLM-Assisted Recruitment Platform

> **How to use this document.** This is a report-ready technical description of the project. It is written to be pasted into an academic report and to answer the questions an examiner, reviewer or new reader is likely to ask: what the system does, which algorithms it uses, how the LLM is used, exactly what is sent to the LLM, what the LLM is forbidden to do, how outputs are validated, and where the approach fails. It deliberately avoids source-file names and code listings and describes the system at the level of method, data flow and design rationale.

---

## Abstract

This project builds a football intelligence platform on the StatsBomb Open Data Premier League 2015/16 event dataset. It answers three analytical questions: *which players play like a given player?*, *which teams played alike?*, and *what does a club's squad look like, where is it weak, and which outside players could address that weakness?* The analytical core is deterministic and fully reproducible: event data are transformed into role-aware per-90 and percentile features; player similarity is weighted cosine similarity over role-standardised feature vectors; team style is PCA followed by k-means clustering with stability-based selection of *k*; and club scouting is a descriptive layer built on within-role percentiles and configured weakness mappings.

On top of this analytical core sits a three-stage, LLM-assisted recruitment workflow. A **Recruitment Agent** converts a free-text scouting brief into a structured requirements object; a **Scouting Agent** calls the existing deterministic analytics to assemble an evidence-backed candidate shortlist and uses an LLM only to improve the *wording* of strengths and trade-offs; and a **Decision Agent** compares only the supplied candidate evidence and writes a ranked, descriptive report. The central design principle is that **the LLM explains and organises evidence but never computes, invents or alters numbers**. Every numerical score, player identity, role, team and minute count is produced by deterministic analytics and is preserved through validation. Structured output is enforced with JSON schemas and Pydantic models, candidate identities are whitelisted, and failures degrade gracefully to the deterministic shortlist.

The system is explicitly descriptive: it does not predict match results, player quality, future performance or transfer value. It is evaluated through stability testing and face validity rather than accuracy, because no ground truth exists for "similar player" or "team style". The report documents the data pipeline, the algorithms, the LLM architecture, the guardrails, the API and interface, the evaluation evidence, and the limitations and ethical considerations.

**Keywords:** football analytics; player similarity; role-aware features; weighted cosine similarity; PCA; k-means; large language models; retrieval-grounded generation; structured output; explainable AI; sports recruitment.

---

## 1. Introduction

### 1.1 Context and motivation

Professional football recruitment is an evidence problem. Scouts and analysts must compare players who play different roles in different tactical systems, within a single league and season, using data that is noisy, sparse and context-dependent. A centre-back and a winger both make passes, but forty passes per ninety minutes means something different for each. A player in a possession-dominant side accumulates different statistics from an identical player in a counter-attacking side. Any useful analytical tool must therefore be **role-aware**, **context-aware**, and **honest about what it can and cannot claim**.

The project addresses this by combining three complementary analytical modules with a carefully constrained LLM layer:

1. **Player recruitment similarity** — find players whose season profile has a similar *shape* to a reference player, within the same broad role, with a feature-level explanation.
2. **Team playing-style classification** — group teams by how they played, using data-driven clusters rather than pre-defined tactical labels.
3. **Club scouting** — describe a squad's strengths, thin positions and weak statistics, and suggest outside candidates whose numbers point in the right direction.
4. **An LLM-assisted recruitment workflow** — turn a natural-language brief into a structured specification, retrieve evidence deterministically, and produce a ranked, readable report without allowing the LLM to fabricate analytics.

### 1.2 Problem statement

The project is guided by a single research question:

> *Can event-level football data support role-aware stylistic similarity, data-driven team-style classification, and an evidence-grounded LLM recruitment assistant, without the language model fabricating, calculating or contradicting the underlying analytics?*

This decomposes into four practical sub-problems:

- How should raw match events be converted into comparable, interpretable player and team features?
- How should similarity be defined so that it reflects style rather than quality, and so that every result can be explained?
- How should team style be discovered rather than imposed, given only twenty teams?
- How can an LLM add natural-language value while remaining strictly subordinate to deterministic evidence?

### 1.3 Contributions

- A reproducible, layered data pipeline that goes from raw event JSON to analysis-ready feature marts, with a blocking quality gate and documented metric definitions.
- A role-aware player similarity model based on weighted cosine similarity over winsorised, z-scored features, with candidate filtering before scoring and per-feature explanations.
- A team-style typology built with PCA and k-means, where *k* is chosen on stability as well as silhouette, and cluster labels are written only after inspecting centroids.
- A descriptive club-scouting layer that produces ratings, strong/thin position verdicts, weak-statistic rankings and candidate shortlists.
- A three-stage LLM architecture that is **retrieval-grounded and explanation-only**: deterministic analytics supply all numbers; the LLM supplies structure and prose; validation prevents invented identities or altered scores.
- An evaluation strategy based on stability and face validity rather than accuracy, appropriate for unsupervised, descriptive models.

### 1.4 Scope and non-goals

The platform covers one competition-season (Premier League 2015/16), outfield players only, five broad roles (centre-back, full-back, central midfield, attacking midfield/wide, striker), and twenty teams. It does **not** predict match results, scorelines, player quality, future performance, transfer value, availability, age, wages or contracts. These are not caveats added at the end; they define the boundary of the product's claims.

---

## 2. Background and conceptual foundations

### 2.1 Event data and feature engineering

StatsBomb records every on-ball action as an event with a type, a player, a team, a timestamp, a possession identifier and pitch coordinates. Events are recorded from the acting team's perspective, always attacking toward *x* = 120 on a 120 × 80 pitch. This convention is crucial: relating one team's pressing to another team's passing requires mirroring the pitch.

Feature engineering converts events into two kinds of quantities:

- **Counts** (passes, shots, pressures, tackles, carries), which are summed over a season and then converted to rates.
- **Rates, shares and percentages** (pass completion, forward-pass share, box-shot share), which require a minimum number of attempts before they are considered meaningful.

The correct order is to **sum counts first and divide once**, rather than averaging per-match rates. This avoids giving undue weight to matches with few actions and is statistically preferable for season-level descriptions.

### 2.2 Similarity, standardisation and the role problem

Cosine similarity measures the angle between two vectors; it is invariant to magnitude and sensitive to direction. If features are standardised to mean zero and unit variance within a group, cosine similarity measures whether two entities deviate from the group average in the same directions and proportions. That is exactly the notion of **profile shape** required here: two players are similar if they are unusual in the same way relative to their role.

The role problem is fundamental. Raw per-90 values are not comparable across roles, so all standardisation, percentile calculation and candidate filtering must happen **within role**. A centre-back must never surface for a winger query because of a coincidental statistical shape.

### 2.3 Unsupervised team-style discovery

Team style has no ground-truth label. The defensible approach is unsupervised: build interpretable style features per team per match, aggregate to season means, standardise across the league, reduce dimensionality with principal component analysis (PCA), and cluster with k-means. Because there are only twenty teams, the choice of *k* must be justified by **stability** (do random restarts and feature subsets recover the same partition?) as well as by silhouette. Labels must be written only after inspecting cluster centroids, not imposed in advance.

### 2.4 Retrieval-grounded LLM generation

A common failure mode of LLM systems is that the model is asked to both retrieve facts and reason over them, and it invents facts when retrieval is incomplete. This project separates the two: **deterministic analytics retrieve and compute**, and the LLM only **organises and explains** the retrieved evidence. This is a retrieval-grounded generation pattern, related to retrieval-augmented generation, but with a stronger constraint: the retrieved evidence is structured, typed and validated, and the LLM's output is schema-constrained and post-validated against the evidence.

The three LLM stages are best understood as **prompt-specialised roles**, not autonomous agents. They do not plan, call tools or loop. The orchestration is a fixed, deterministic pipeline with three LLM calls; the "agency" is in the division of labour and the specialised system instructions.

---

## 3. Dataset

### 3.1 Source and scale

| Property | Value |
|---|---|
| Source | StatsBomb Open Data |
| Competition-season | Premier League 2015/16 |
| Matches | 380 |
| Teams | 20 |
| Events | 1,313,773 |
| Lineup rows | 13,678 |
| Team-match rows | 760 |
| Qualified outfield players | 344 (≥ 600 minutes) |
| Roles | CB, FB, CM, AM_W, ST |
| Goalkeepers | Excluded |

The dataset is event-level: every pass, carry, shot, pressure, tackle, interception, clearance, duel and recovery, each with coordinates. This depth is why the dataset was chosen. Aggregated commercial APIs cannot support role-aware spatial features or team pressing metrics. The trade-off is **event depth over recency**: the platform is a demonstration of method on a historical season, not a live scouting feed.

### 3.2 Data layers

The pipeline is layered so that each stage only reads from the stage above it and never edits it. This makes every analytical result traceable to the event it came from.

```mermaid
flowchart LR
    SB[("StatsBomb<br/>Open Data")] --> RAW
    subgraph PIPELINE["Data pipeline"]
        direction LR
        RAW["Raw layer<br/>unchanged JSON + manifest"]
        STG["Staging layer<br/>canonical Parquet tables"]
        CUR[("Curated layer<br/>DuckDB")]
        FEAT["Feature marts<br/>player + team"]
        MODEL["Models<br/>similarity + style clusters"]
        RAW --> STG --> CUR --> FEAT --> MODEL
    end
    QC{{"Quality gate<br/>hard checks"}} -.blocks.-> CUR
    CFG[/"Version-controlled<br/>analytical configuration"/] -.configures.-> FEAT
    CFG -.configures.-> MODEL
```

- **Raw:** unchanged source JSON plus a manifest. Never overwritten.
- **Staging:** canonical tables for matches, players, lineups and events. Events are flattened from nested JSON into a consistent schema; coordinates are split; type-specific fields are retained; booleans are normalised.
- **Curated:** a DuckDB database holding canonical tables and feature marts.
- **Feature marts:** player-match counts, player-season metrics, team-match style features, team-season aggregates, and the fitted team-style model.
- **Models:** the similarity engine and the team-style clustering model.

A **blocking quality gate** runs hard checks on schema, uniqueness, referential integrity and football sanity. If any hard check fails, the build stops, so downstream marts cannot be built from invalid data.

### 3.3 Data-quality decisions worth documenting

- **Minutes** are computed from each player's position spells in the lineup data, as the sum of each spell's duration. This correctly excludes temporary off-pitch gaps and handles red cards, tactical shifts and substitutions without special cases. Stoppage time is included, so a full match is slightly longer than ninety minutes and all players in a match are scaled consistently.
- **Doubled apostrophes** in some player names are repaired during staging, while the raw layer stays byte-identical to the source.
- **Team-minute reconciliation** warns on a small number of team-matches where summed minutes deviate from eleven times match length. The causes are genuine source quirks (temporary absences, red cards, inconsistent lineups), and they are surfaced rather than silently corrected.
- **Percentiles** are computed within role group over qualifying players, because a percentile across all roles would be meaningless.

---

## 4. System architecture

The system has four layers: analytics, API, LLM workflow, and interface.

```mermaid
flowchart TB
    UI["Web interface<br/>overview, players, teams, matches,<br/>scouting workspace, AI assistant"]
    API["Read-only REST API<br/>analytics endpoints + agent endpoint"]
    ANA["Deterministic analytics<br/>features, similarity, clustering, scouting"]
    DB[("DuckDB feature marts<br/>read-only per request")]
    LLM["LLM workflow<br/>three specialised stages"]

    UI --> API
    API --> ANA
    ANA --> DB
    API --> LLM
    LLM --> ANA
```

**Design properties:**

- The API is **read-only** for analytics; database connections are opened per request and closed immediately.
- The API does not recalculate analytics in the HTTP layer; it calls the existing analytical modules.
- The LLM layer sits **on top of** analytics and never replaces them. It receives structured evidence, not raw database access.
- The interface consumes the API and does not create new scouting algorithms.

The separation matters for reproducibility and trust: the same analytics serve the player pages, the team pages, the scouting workspace and the LLM workflow.

---

## 5. Data preprocessing and feature engineering

### 5.1 From events to player-match counts

Each event is converted into a set of operational flags, then summed per player per match. The definitions are fixed and documented so that they cannot drift silently. Key definitions:

| Concept | Operational definition |
|---|---|
| Completed pass | A pass with no failure outcome |
| Open-play pass | A pass excluding throw-ins, corners, free kicks, goal kicks and kick-offs |
| Forward pass | A completed pass whose end point is at least 5 pitch units nearer the opponent goal line |
| Progressive pass/carry | An action that reduces distance-to-goal by at least 10 units |
| Long pass | A pass of at least 30 pitch units |
| Final-third entry | An action that starts outside the final third and ends inside it |
| Box entry | An action that starts outside the penalty area and ends inside it |
| Key pass | A pass that directly creates a shot |
| xG assisted | The sum of shot xG credited to the assisting passer |
| Turnover | Miscontrol + dispossession + failed pass under pressure |
| Aerial win | An aerial-won flag nested under the relevant event type |
| Defensive action height | Mean x-coordinate of a player's defensive actions |

Pitch geometry is shared across player and team features so definitions cannot diverge: goal centre at (120, 40); penalty box at *x* ≥ 102 and 18 ≤ *y* ≤ 62; final third at *x* ≥ 80; Zone 14 as the central pocket just outside the box; halfspaces as the channels between the box edge and the central strip; wide channel as the area outside the box width in the attacking half.

### 5.2 From player-match counts to player-season metrics

Season counts are summed across matches, then converted into three families:

- **Per-90 volume metrics:** `count / minutes × 90`.
- **Guarded rates and shares:** `numerator / denominator`, but null when the denominator is below a minimum attempt threshold. For example, pass completion requires at least 100 attempted passes; shot shares require at least 20 shots; aerial win percentage requires at least 20 aerials. This prevents tiny samples from producing extreme, misleading rates.
- **Possession-adjusted defensive volume:** defensive counts are scaled by `0.5 / (1 − possession share)`. A team with 50% possession is unchanged; low-possession teams are scaled down and high-possession teams up, so defensive volume is comparable across styles.

Each metric also receives a **within-role percentile**, which is what users actually read. Percentiles are robust to outliers and easy to interpret.

### 5.3 Role assignment

StatsBomb records roughly twenty-five granular positions. These are collapsed into five broad outfield groups:

- **CB:** centre-backs.
- **FB:** full-backs and wing-backs.
- **CM:** central midfielders, including defensive and holding midfielders.
- **AM_W:** attacking midfielders, wingers and wide midfielders.
- **ST:** strikers and centre-forwards.

Each player is assigned the role in which they played the most minutes over the season. Goalkeepers and unrecognised positions are excluded. The dominant single position is retained for display, but the broad role drives all comparisons.

### 5.4 From events to team-match style features

Twenty-eight style features are computed per team per match, grouped into eight dimensions:

1. **Possession and circulation:** possession share, pass completion, passes per possession, backward-pass share.
2. **Progression and directness:** forward distance per pass, progressive actions per 100 passes, long-pass share, final-third entries per 100 passes.
3. **Territory:** field tilt, attacking-third touch share, mean action height.
4. **Width and crossing:** wide-touch share, halfspace-touch share, Zone 14 entries per 100 passes, cross share, switch share.
5. **Pressing and defensive height:** PPDA (passes allowed per defensive action), defensive-action height, high-regain share.
6. **Transitions:** counter-attack shot share.
7. **Chance profile:** shots per 100 passes, box-shot share, mean shot distance, non-penalty xG per shot, set-piece shot share.
8. **Risk and ball security:** turnovers per 100 passes, pass completion under pressure, own-half loss share.

Two implementation details are essential for interpretation:

- **Opponent-relative metrics.** Possession share, field tilt and PPDA only mean something with both teams in view. Raw counts are computed per team and then joined to the opponent's row in the same match. Possession share and field tilt are validated to sum to exactly 1.0 across the two teams of every match.
- **The coordinate flip.** StatsBomb records events from the acting team's perspective. To relate one team's pressing to the other team's passing, the pitch must be mirrored: PPDA pairs a team's defensive actions in the attacking 60% with the opponent's passes in the corresponding mirrored zone.

Season aggregation keeps both the **mean** and the **match-to-match standard deviation** of every feature. The standard deviation is a style signal in its own right: a rigid side and an adaptable side can share a season average, and the spread distinguishes them. However, only the means are clustered, because 28 means plus 28 standard deviations over 20 teams would be far more dimensions than the sample supports.

---

## 6. Module A — Player recruitment similarity

### 6.1 Objective

Given a reference player, return a ranked list of other players in the same role whose season profile has a similar shape — who deviate from their role's average in the same directions and by similar amounts — with an explanation of *why* each candidate is similar and where the differences lie.

### 6.2 Feature construction

Each role has its own feature list and its own weights, held in a version-controlled analytical configuration rather than hard-coded. Roles carry roughly 15–23 features each, spanning:

- passing volume, completion, forward and long-pass share;
- progression through passes and carries, final-third and box entries;
- chance creation (key passes, xG assisted, crosses, through balls);
- shooting (non-penalty shots, non-penalty xG, box-shot share, xG per shot);
- defensive volume and height (pressures, tackles, interceptions, blocks, recoveries);
- duels and aerials (dribble success, aerial involvement, aerial win percentage);
- off-ball context (attacking-third touch share, final-third receptions, pressured actions);
- tactical zones (Zone 14 receptions and entries, halfspace touch share, wide touch share).

Three design choices shape what the model can see:

- **Everything is within role.** Standardisation, percentiles and candidate filtering all happen inside the role group.
- **Defensive volume is possession-adjusted**, so players in low-possession teams are not flattered by having more defending to do.
- **Zone features combine left and right**, so the features are mirror-invariant: a left-sided and a right-sided player in the same role should read as similar.

**Finishing is deliberately excluded.** Non-penalty goals minus xG is shown for context but never used as a feature, because one season of finishing is largely variance; a similarity model that rewarded it would rank players by luck.

### 6.3 Scaling pipeline

Within each role group:

1. **Winsorise** each feature at the 1st and 99th percentile, so one freak season cannot stretch the scale for everyone. Raw values remain what the user sees.
2. **Z-score** each feature, giving every feature comparable spread.
3. **Impute** missing features to the role mean (z = 0) rather than dropping the player, while recording per-player **coverage** — the share of features actually present.
4. **Exclude** candidates below a coverage threshold (70%) as too sparse to compare fairly.

### 6.4 Similarity algorithm

Similarity is **weighted cosine similarity** on the standardised vectors:

```text
sim(a, b) = Σ (w_i · a_i · b_i)
            ─────────────────────────────────────────────
            sqrt( Σ (w_i · a_i²) ) · sqrt( Σ (w_i · b_i²) )
```

where `a_i` and `b_i` are the z-scored feature values for the two players and `w_i` is the configured importance of feature *i* for the role.

This is mathematically equivalent to plain cosine similarity on vectors scaled by the square root of the weights:

```text
scaled = z · sqrt(w)
sim    = cosine(scaled_a, scaled_b)
```

Because the inputs are z-scores centred on the role mean, the score measures whether two players deviate from their role's average in the same directions and proportions — **profile shape**, not raw output. Cosine similarity ignores magnitude, which is intended: two players with the same style but different volume should still be similar, because this is a style model.

### 6.5 Filtering before scoring

Candidates are restricted to the reference player's role and to the minutes and coverage thresholds **before** any similarity is computed. This has two consequences:

- A centre-back cannot surface for a winger query because of a coincidental statistical shape.
- The score is computed only among players who are genuinely comparable.

A softer low-minutes warning marks players between the minimum and a higher threshold, rather than removing them, so a recruiter can see promising small-sample players with an explicit caveat.

### 6.6 Explanation of results

Every result is decomposed into a **weighted per-feature distance**:

```text
gap_i = |z_ref,i − z_candidate,i| · w_i
```

Small gaps indicate dimensions where the players match; large gaps indicate genuine differences. The system reports the dimensions where the players are closest and the dimensions where they differ most, with raw values shown alongside. This means a similarity score can always be traced back to football: not "0.82" but "similar in progressive passing and pressing, different in aerial involvement".

### 6.7 Worked examples and face validity

The model recovers known football relationships without being told about them:

- N'Golo Kanté → Idrissa Gueye (0.80), Jack Cork and Mousa Dembélé — the other ball-winning midfielders.
- Mesut Özil → Kevin De Bruyne (0.85), David Silva and Dimitri Payet — the other creative playmakers.
- Non-penalty xG leaders are Agüero, Vardy and Kane; expected-assist leaders are De Bruyne and Özil; aerial leaders are Kompany among centre-backs and Andy Carroll among strikers.

### 6.8 Validation

There is no ground truth for "similar player", so the model is evaluated on **stability** — whether answers survive perturbations that should not change them — and on **face validity**. Results on the full dataset (344 qualifying players, top-10 lists):

| Check | Result | Interpretation |
|---|---|---|
| Keep a random 80% of matches, five seeds | **81.2%** of top-10 retained (sd 0.7%) | Rankings reflect season-long style, not a handful of matches |
| Raise the minutes threshold to 900 / 1200 | **98.0% / 98.4%** retained | Answers are not an artefact of the 600-minute cut-off |
| Role weights versus equal weights | **91.7%** retained | The weights refine the result; the feature *lists* do most of the work |

**How overlap is measured.** Only baseline recommendations that could still be returned are counted. Raising the minutes threshold pushes some players below the qualifying threshold entirely; scoring those as "lost recommendations" would measure candidate-pool shrinkage rather than ranking stability. An earlier version of the check did exactly that and understated stability — most severely at the 1200-minute threshold, where the raw 76% was almost entirely pool shrinkage.

The weight-sensitivity result is worth stating plainly: hand-tuned role weights change roughly one recommendation in twelve. They are a refinement, not the engine. A reviewer should scrutinise the role feature *lists* first and the weights second.

### 6.9 Limitations of the similarity model

- **Similarity is descriptive.** It means two players *do similar things*. It is not evidence of equal quality, tactical fit for a specific system, or transfer value.
- **Team context is not removed.** A player in a dominant possession side looks different from the same player in a counter-attacking side. Possession adjustment addresses this for defensive volume only; nothing corrects passing volume, territory or touch location. This is the model's biggest systematic bias.
- **Role misassignment propagates.** A genuine hybrid who spent half a season in midfield is compared against one group and may read oddly in it.
- **Sparse profiles are imputed to average.** A player missing 25% of features has those features silently set to the role mean, making them look more average than they are. Coverage is shown on every result, and players below 70% coverage are excluded.
- **Rates on small samples are null, not wrong.** Below their minimum-attempt guards, rates are omitted; this interacts with imputation, because a low-volume player has more imputed features.
- **Cosine ignores magnitude.** Two players with the same shape but very different volume score as similar. This is intended, but it surprises people expecting output to matter.
- **One season is one season.** Nothing distinguishes a stable style from a single unusual campaign.
- **No age, value, wage, contract, injury or availability data** exists in the source, so these cannot be filtered or reported.

---

## 7. Module B — Team playing-style classification

### 7.1 Objective

Build a data-driven typology of how the twenty teams played, report each team's position on the main style axes, and provide nearest-team comparisons that are not trapped by hard cluster boundaries.

### 7.2 Pipeline

```text
28 style features per team per match
  → aggregate to season means (and standard deviations)
  → z-score across the league
  → PCA down to the components explaining the variance target
  → k-means over a small range of k
  → score each k on silhouette AND stability
  → choose k
  → name clusters only after inspecting centroids
  → compute nearest teams and outlier distances
```

### 7.3 Standardisation and PCA

Season style means are z-scored across the league, then reduced by PCA. The retained components explain at least 80% of the variance. Five components explain **84.2%**:

| Axis | Variance share | High end | Low end |
|---|---|---|---|
| PC1 | 38.6% | passes per possession, possession share, field tilt, pass completion | forward distance per pass, cross share, turnovers, long passes |
| PC2 | 19.9% | attacking-third touches, mean action height, high regains, box shots | progressive actions per pass, backward passes, own-half losses, shot distance |

PC1 is best read as **control versus directness**; PC2 as **advanced territory versus a deep, long-range game**. Neither axis was chosen in advance; they are what the data produced.

### 7.4 Choosing k

With only twenty teams, a silhouette score computed on so few points moves sharply for small changes, so stability is the more trustworthy measure. Candidates were scored on silhouette and on the mean adjusted Rand index (ARI) between partitions found by 25 random restarts:

| k | Silhouette | Stability (ARI) | Smallest cluster |
|---|---|---|---|
| **3** | **0.276** | **1.000** | 6 |
| 4 | 0.241 | 0.743 | 3 |
| 5 | 0.215 | 0.658 | 2 |
| 6 | 0.184 | 0.564 | 2 |

*k* = 3 wins on both measures and is also the smallest candidate, so no trade-off arises. Every random restart finds the identical partition. Dropping a random 20% of features and refitting still reproduces it at ARI 0.87.

### 7.5 The three style clusters

Labels were written only after inspecting centroid z-scores:

| Cluster | Teams | Defining evidence (centroid z-scores) |
|---|---|---|
| **Possession-dominant high press** | Arsenal, Chelsea, Liverpool, Man City, Man Utd, Spurs | field tilt +1.33, possession +1.27, passes per possession +1.22, defensive height +1.08; PPDA −1.18 (low = aggressive), long passes −1.14 |
| **Direct and wide** | Crystal Palace, Leicester, Norwich, Southampton, Sunderland, Watford, West Brom, West Ham | forward distance per pass +0.94, cross share +0.93, long passes +0.90, turnovers +0.96; possession −0.91, pass completion −1.04 |
| **Deep build-up, low territory** | Bournemouth, Aston Villa, Everton, Newcastle, Stoke, Swansea | own-half losses +0.77, backward passes +0.71, PPDA +0.39 (high = passive); attacking-third touches −1.16, high regains −1.16, mean action height −1.02 |

The middle cluster is deliberately **not** called "counter-attacking": counter-attack shot share is not among its defining features, so the evidence does not support that name, however natural it sounds for those teams. Naming a cluster after a trait it does not actually show is the most common way this kind of model misleads.

### 7.6 Beyond hard boundaries

Nearest-team similarity is computed by **Euclidean distance in the original standardised feature space**, not the PCA projection, so nothing is lost to discarded variance. Euclidean rather than cosine is used because for team style the *magnitude* of a trait matters, not only its direction: a side that presses slightly higher than average should not read as identical to one that presses far higher.

Neighbours cross cluster lines freely — Liverpool's nearest sides are Spurs, Chelsea and Everton, the last from a different cluster — which is the point: a team sitting between two styles should not be trapped by its label.

**Outliers are surfaced, not hidden.** Distance to a team's own centroid is stored and reported. Arsenal (4.89) is the least typical member of the possession cluster and Leicester (4.78) of the direct cluster — both genuinely unusual sides that season.

### 7.7 Face validity

The features recover the season without being told anything about it:

- Possession sides: Man Utd (.583), Arsenal (.575), Liverpool, Spurs and Man City top; West Brom (.402) and Sunderland bottom.
- Direct sides: West Brom, Leicester and Sunderland highest for forward distance per pass.
- Pressing sides: Spurs (PPDA 1.92) and Liverpool (1.93) most aggressive; Sunderland and West Brom least.
- Leicester's title profile: 100th percentile for shots and final-third entries per 100 passes; 95th for directness, counters, width and crossing; 5th–15th for possession, pass completion and backward passes.
- Set-piece reliance: Crystal Palace and West Brom highest; league mean 25.5%, matching published benchmarks.

### 7.8 Limitations of the style model

- **Style and quality are entangled.** The possession cluster is exactly the "big six", and possession share and field tilt correlate with team strength, so that cluster partly reflects quality, not only tactics. This is the sharpest criticism of the model. The counter-evidence is the direct cluster, which contains the champions (Leicester) alongside two relegated sides (Norwich, Sunderland): teams at opposite ends of the table sharing one style. So the clusters are not merely a league table, but on the possession axis the two effects cannot be separated with one season of one league.
- **Twenty observations is a very small sample.** PCA on 28 features over 20 points is unstable in principle. What justifies trusting this solution is the stability evidence — perfect ARI across restarts and 0.87 across feature subsets — not the sample size, which is poor.
- **A label is a summary, not a boundary.** Nearest-team similarity is computed in the full standardised space, and neighbours cross cluster lines.
- **Outliers exist and are surfaced**, not hidden.
- **Season means hide in-season change.** A side that changed manager or shape in January is represented by one averaged profile.
- **Opponent quality is not controlled.** Over 38 matches the schedule roughly balances, but game-state effects do not.
- **Clusters are descriptive.** They say how teams played, not how well.

---

## 8. Module C — Club scouting

This module adds no new data; it is a descriptive layer built on the player marts and the style model. Every threshold lives in the version-controlled analytical configuration.

### 8.1 Player rating

A player's **rating** is the weighted mean of their within-role percentiles on that role's features, scaled 0–100, using the same weights as the similarity engine. Metrics where a high value merely *describes* a player rather than *distinguishes* them — turnovers, share of actions under pressure — are excluded, because a top-percentile turnover rate is not a strength. A player needs 70% feature coverage to be rated.

The rating says how strongly a player's numbers stand out for their role in this league and season, not how good they are.

### 8.2 Strong and thin positions

For each role, the **first-choice unit** is the top *N* players by minutes (CB 2, FB 2, CM 3, AM_W 3, ST 1). The unit rating is their minutes-weighted mean rating, ranked against the same role at the other clubs. Top third is **Strong**, bottom third **Weak**, the rest **Average**. A role is **Thin** when fewer than one reserve beyond the starters has played 900 minutes. The page shows the weakest starter beside the average, because one star can hide a poor partner.

### 8.3 Weak statistics

A club is ranked on thirteen team metrics that have a defensible direction of *better*, so rank 1 is always the best club whether the metric is better high (pass completion) or better low (PPDA, turnovers). Style choices such as width, long-ball share, switching, set-piece share and possession are never judged, because they are choices of style, not quality.

### 8.4 Targets

Candidates are players at other clubs with enough minutes. Two entry points:

- **Fill a position:** rank candidates by role rating or by a named profile — a weighted list of metrics, scored as a weighted mean percentile — and show each against the club's weakest starter. Profiles include ball-playing centre-back, aggressive stopper, attacking full-back, defensive full-back, deep-lying playmaker, ball-winning midfielder, box-to-box carrier, chance creator, dribbling winger, goal-threat winger, poacher, target man and pressing forward.
- **Fix a weak statistic:** map a weak team metric to the roles and player metrics that address it. That mapping is analytical judgement, not a proven causal link, and the interface says so.

### 8.5 Limitations of the scouting layer

- **Style bias.** Ratings reward volume of passing, progression and defensive actions, so low-possession sides rate low in a role while winning matches. Leicester's title-winning centre-backs and full-backs rank near the bottom. "Weak" means *thin on these statistics*, not *bad*.
- **One league, one season.** Targets are 2015/16 Premier League players only.
- **No price, age, contract or availability data** in the source.
- **Goalkeepers are excluded**, so there is no goalkeeper analysis.
- **Small league.** Ranks out of 20 are a coarse signal.
- **Shortlists and notes** belong to the user and are stored separately from the analytical database.

---

## 9. The LLM-assisted recruitment workflow

This is the part of the system most likely to be questioned, so it is described in detail: the design principle, the orchestration, what each stage receives and returns, what is sent to the LLM, what is withheld, how structured output is enforced, how hallucinations are controlled, and how failures are handled.

### 9.1 Central design principle: the LLM explains, the analytics compute

The system is built on a strict division of labour:

| Responsibility | Owner |
|---|---|
| Retrieve player and team data | Deterministic analytics over DuckDB |
| Compute similarity, ratings, percentiles, rankings | Deterministic analytics |
| Identify candidate IDs, names, teams, roles, minutes, scores | Deterministic analytics |
| Parse a free-text brief into a structured specification | LLM |
| Improve the wording of strengths and trade-offs | LLM |
| Compare candidates and write a ranked narrative report | LLM |
| Invent or alter a numerical value | **Forbidden** |
| Add a player not in the evidence | **Forbidden** |

The LLM never queries the database, never calls analytical functions and never performs arithmetic. It receives evidence that the deterministic layer has already produced and is asked to organise or explain it.

### 9.2 Orchestration flow

One API request triggers a fixed three-stage pipeline:

```mermaid
sequenceDiagram
    participant U as User
    participant O as Orchestrator
    participant R as Recruitment Agent (LLM)
    participant D as Deterministic Analytics
    participant S as Scouting Agent (LLM optional)
    participant C as Decision Agent (LLM)

    U->>O: team_id, brief, candidate_limit, min_minutes, optional reference player
    O->>R: Natural-language brief
    R-->>O: Structured recruitment requirements
    O->>D: Compute club context (styles, role strengths, weak metrics)
    D-->>O: Club context
    O->>D: Retrieve role candidates, weakness candidates, similar players
    D-->>O: Evidence rows with IDs, scores, minutes, metrics
    O->>S: Requirements + evidence JSON
    S-->>O: Shortlist with improved strengths/trade-offs (or deterministic fallback)
    O->>C: Brief + requirements + club context + shortlist
    C-->>O: Ranked decision report
    O->>O: Validate IDs, ranks, names
    O-->>U: Requirements + club context + shortlist + decision report
```

The orchestrator is deterministic. It does not let the LLM decide which analytics to run or in what order. This is important: it makes the workflow auditable and prevents the model from wandering into unsupported analysis.

### 9.3 Stage 1 — Recruitment Agent

**Purpose:** convert a free-text scouting brief into a validated recruitment specification.

**System instruction (summary):** The model is told it is the Recruitment Agent for a football scouting platform. It must convert the brief into a validated specification; use only CB, FB, CM, AM_W or ST for the target role; set the role to null and mark uncertainty if the role cannot be determined; distinguish explicit requirements from assumptions; put unknown or unavailable information into a missing-information field; not calculate scores or invent football statistics; and never imply that targets are current, because the dataset is historical Premier League 2015/16.

**User prompt contents:**

```text
Extract a recruitment specification from this brief.

Brief:
<the user's natural-language brief>

Return JSON matching the requested Pydantic schema.
```

**What is sent to the LLM:** only the natural-language brief and the system instruction. No player data, no club data, no scores.

**Structured output schema:**

| Field | Meaning |
|---|---|
| `target_role` | One of the five roles, or null |
| `role_uncertain` | Whether the role could not be determined |
| `desired_characteristics` | Desired playing characteristics |
| `tactical_requirements` | Tactical context from the brief |
| `relevant_team_metrics` | Team metrics implied by the brief |
| `explicit_requirements` | Requirements explicitly stated |
| `constraints` | Constraints stated in the brief |
| `assumptions` | Inferences the model had to make |
| `missing_information` | Information not available in the brief |
| `ambiguity_notes` | Notes on ambiguity |

The separation between explicit requirements and assumptions is a deliberate transparency mechanism: the model may infer, but it must mark the inference.

### 9.4 Stage 2 — Deterministic retrieval, then Scouting Agent

This stage begins with **deterministic retrieval**, not with the LLM. The system uses three analytical tools:

1. **Role candidates:** outside players in the requested role, ranked by role rating, with the club's weakest starter as a comparison point.
2. **Weakness candidates:** outside players whose role and metrics address a weak team statistic, based on the configured weakness mapping.
3. **Player similarity:** players similar to an optional reference player, using the existing similarity engine.

Each tool returns rows containing player IDs, names, teams, roles, minutes, scores, coverage and supporting evidence. These rows are assembled into a candidate pool, de-duplicated by player ID, and sorted by candidate score and similarity.

If the brief did not name relevant team metrics, the system falls back to the club's weakest mapped metrics, so the shortlist is still grounded in the club's actual weaknesses.

**Scouting Agent:**

**System instruction (summary):** The model is told it is the Player Scouting Agent and that the deterministic analytics engine supplies all numerical evidence. It must never invent player IDs, names, scores, metrics, roles or teams; use only the supplied evidence; keep unavailable fields null; clearly mark descriptive scores and historical data; note that goalkeepers and non-outfield roles are unavailable; and state that the platform cannot provide age, value, wages, contracts, injuries or availability.

**User prompt contents:**

```text
Improve only the strengths and tradeoffs for these evidence-backed candidates.
Do not change names, IDs, scores, teams, roles, or minutes.
Evidence:
<full shortlist as JSON, including candidate IDs, names, teams, roles,
 minutes, candidate scores, similarity scores, coverage, sources and
 supporting evidence>

Recruitment requirements:
<structured requirements as JSON>
```

**What is sent to the LLM:** the complete structured shortlist (candidate identities, scores, minutes, roles, sources and supporting evidence) and the structured recruitment requirements. This is derived feature-mart data, not raw events and not database credentials.

**Structured output schema:** the same shortlist shape — candidates with strengths and trade-offs, data sources used, and limitations.

**Post-processing:** the system keeps the deterministic shortlist as the source of truth. It copies only the `strengths` and `weaknesses_or_tradeoffs` text from the LLM response onto the deterministic candidates, matching by player ID, and merges the response's list of data sources. It does not accept changed names, IDs, scores, teams, roles or minutes. If the LLM call fails or returns malformed output, the deterministic shortlist is returned unchanged.

This is the most important guardrail in the workflow: the LLM is used as a **copy editor**, not as an analyst.

### 9.5 Stage 3 — Decision Agent

**Purpose:** compare only the supplied candidate evidence and produce a ranked, descriptive recruitment report.

**System instruction (summary):** The model is told it is the Decision Agent for a football recruitment team. It must evaluate only the evidence supplied in the prompt; not calculate or alter numerical scores; not invent player strengths, weaknesses or data; compare trade-offs and uncertainty; distinguish strong, moderate and weak evidence; never promise a signing or predict future performance; preserve candidate IDs and names exactly; and keep the final conclusion descriptive and historical.

**User prompt contents:**

```text
Create an evidence-based recruitment report.
Only use candidate IDs and names present in the supplied shortlist.
Do not change or calculate numerical scores.

Recruitment brief:
<original brief>

Recruitment requirements:
<structured requirements as JSON>

Club context:
<club context as JSON: team, cluster label, role strengths, weakest metrics;
 the weakest player within each role strength is compacted to player_id,
 player_name, role, primary_position, minutes and rating>

Candidate evidence:
<shortlist as JSON>
```

**What is sent to the LLM:** the brief, the structured requirements, the club context, and the full candidate shortlist. The club context is deliberately compacted: the weakest player within each role is reduced to six fields, so the prompt does not carry a large, unnecessary player record. This keeps the payload smaller and focuses the model on the evidence that matters.

**Structured output schema:**

| Field | Meaning |
|---|---|
| `recruitment_brief_summary` | Restatement of the brief |
| `club_context_summary` | Summary of the club situation |
| `candidate_comparison` | Comparative observations |
| `ranked_recommendations` | Ordered candidates with reasons, trade-offs and evidence strength |
| `reasons` | Overall reasoning |
| `tradeoffs_and_risks` | Trade-offs and risks |
| `data_limitations` | Data limitations |
| `final_conclusion` | Descriptive conclusion |

Each recommendation contains a player ID, player name, rank, reasons, trade-offs and an evidence-strength label of strong, moderate or weak.

**Post-processing (identity and rank enforcement):**

1. Build a whitelist of candidate IDs from the deterministic shortlist.
2. Remove any recommendation whose player ID is not in the whitelist.
3. Remove duplicate player IDs.
4. Sort recommendations by their reported rank.
5. Renumber ranks from 1.
6. Overwrite the player name with the deterministic candidate's name.

This means the LLM can choose the ordering, but it cannot introduce a player, duplicate a player or change a player's name.

### 9.6 Empty-evidence behaviour

If no candidate meets the analytical filters, the Decision Agent does not call the LLM. It returns a deterministic report stating that no evidence-based shortlist can be produced from the available data, with the shortlist's limitations. This avoids asking a language model to reason about an empty evidence set, which is a common source of invented candidates.

### 9.7 What is sent to the LLM — consolidated view

| Stage | System instruction | User payload | Response schema | Notes |
|---|---|---|---|---|
| Recruitment | Role and rules for structured extraction | Free-text brief only | Recruitment requirements | No player data |
| Scouting | Rules forbidding invention; evidence-only editing | Full deterministic shortlist + requirements | Shortlist with strengths/trade-offs | LLM edits wording only; deterministic fallback on failure |
| Decision | Rules for evidence-only comparison and ranking | Brief + requirements + compacted club context + shortlist | Decision report | ID whitelist, rank normalisation and name overwrite after generation |

### 9.8 What is *not* sent to the LLM

- **No raw event data.** The LLM sees derived season metrics and percentiles, not the 1.3 million events.
- **No database paths, SQL or credentials.**
- **No API keys or provider secrets.**
- **No unsupported personal data.** The only personal data are player names, clubs and positions, all of which are public football information.
- **No conversation history across requests.** Each request is independent; the model has no memory. The interface can save conversations in the browser, but that stored history is not sent to the LLM as context.
- **No free-form tool access.** The model cannot query the database or decide to run an analysis.

### 9.9 Structured output enforcement

Structured output is enforced at three levels:

1. **Schema definition.** Every LLM response is modelled as a typed schema with named fields and types.
2. **Provider-level constrained decoding.**
   - For the Groq provider, the schema is converted into a strict JSON schema: every object lists all properties as required and sets `additionalProperties: false`. Strict mode uses constrained decoding, so the model cannot emit schema-invalid JSON. Schemas containing free-form objects fall back to best-effort mode.
   - For the Gemini provider, the request sets a JSON response MIME type and supplies the response schema, so generation is guided toward the schema.
3. **Application-level validation.** The response is parsed and validated against the typed model. A tolerant JSON extractor strips Markdown fences and surrounding prose if necessary. If validation fails, a response error is raised.

### 9.10 Error handling and graceful degradation

- **Configuration errors** (missing API key, unsupported provider, missing SDK) raise a configuration error, which the API maps to HTTP 503 with a code indicating the LLM is not configured.
- **Provider or response errors** raise a response error, which the API maps to HTTP 502 with a code indicating the LLM request failed.
- **Scouting Agent failure** is non-fatal: the deterministic shortlist is returned unchanged.
- **Decision Agent failure** is fatal to the request but does not corrupt data; the API returns a clean error envelope.
- **Request validation** (for example, a team ID below 1 or a brief shorter than 10 characters) returns HTTP 422.

### 9.11 Providers, models and configuration

The provider abstraction supports **Groq** and **Gemini**. Each of the three stages can be assigned a provider independently through environment configuration. The code defaults to Groq for recruitment and scouting and Gemini for the decision stage; the example configuration matches these defaults, and any stage can be overridden.

| Setting | Default / example |
|---|---|
| Recruitment provider | Groq by default; configurable |
| Scouting provider | Groq by default; configurable |
| Decision provider | Gemini by default; configurable |
| Groq model | `openai/gpt-oss-120b` |
| Gemini model | `gemini-3.8-flash` default; example selects `gemini-3.5-flash-lite` |
| Request timeout | 30 seconds |
| API keys | Read only by the backend; never serialised to responses or frontend |

The provider services are cached per provider within an orchestrator instance, so two stages using the same provider share a client.

### 9.12 Security, logging and privacy

- API keys are read from environment configuration and are never returned to the client.
- On Groq request failure, the error message is redacted to remove the API key, the system instruction and the user prompt before logging.
- Logs record the stage name, provider, model, request body size in bytes, HTTP status and a truncated error message. They do **not** log the prompt or candidate evidence.
- The API error envelope omits database paths, SQL and stack traces.
- Each request opens a read-only database connection and closes it immediately.

### 9.13 Why three stages instead of one prompt?

- **Separation of concerns.** Parsing a brief, retrieving evidence and writing a decision are different tasks with different failure modes. Separating them makes each prompt simpler and easier to validate.
- **Deterministic retrieval between stages.** The middle stage can call analytics after the brief has been structured, so retrieval is guided by the parsed requirements rather than by raw text.
- **Independent validation.** Each stage has its own schema and post-processing. The decision stage can be validated against the shortlist even if the scouting stage's prose is imperfect.
- **Graceful degradation.** A failure in the scouting stage does not destroy the deterministic shortlist, and an empty shortlist bypasses the decision model entirely.
- **Auditability.** It is clear which stage produced which part of the response, which is valuable for a recruitment workflow where trust matters.

### 9.14 Limitations of the LLM layer

- **No conversational memory.** Each request is stateless. The interface's saved history is a convenience, not model context.
- **The LLM still writes prose.** It can phrase a trade-off poorly or emphasise the wrong evidence. The numerical and identity guardrails do not guarantee good judgement.
- **Prompt-level constraints are not formal proofs.** The system instruction says "do not invent", and post-processing enforces identities and ranks, but the model could still describe a supplied metric misleadingly. This is why the numerical evidence is shown alongside the prose in the interface.
- **Provider dependence.** Latency, availability and output quality depend on the external provider.
- **No automated evaluation of prose quality.** The tests verify structure, identity preservation, fallback behaviour and error handling, not the literary quality of the report.
- **Historical scope.** The model is instructed not to imply current availability, but the interface also states the historical scope explicitly, because instructions alone are not a guarantee.

---

## 10. API design

The backend exposes a read-only analytics API plus one LLM-powered endpoint.

### 10.1 Analytical endpoints

| Endpoint | Purpose |
|---|---|
| Health and readiness | Liveness and required-table readiness |
| Overview | Dataset counts |
| Players | Search, filter, paginate and retrieve player season data |
| Player matches | Match-by-match player statistics |
| Player comparison | Compare selected player-season records |
| Teams | Team season metrics and style classification |
| Team matches | Team match history |
| Team comparison | Compare selected teams |
| Matches | Match metadata, filters and details |
| Match lineups | Lineup records |
| Similar players | Role-aware similarity engine |
| Team styles | Persisted style classifications |
| Club report | Club diagnosis rendered as Markdown |
| Role targets | Candidate rankings for a role |
| Weakness targets | Candidate rankings for a weak team statistic |

### 10.2 Agent endpoint

A single POST endpoint accepts a team ID, a brief, an optional candidate limit, an optional reference player ID and a minimum-minutes threshold, and returns the four-part response: recruitment requirements, club context, candidate shortlist and decision report.

**Request constraints:** team ID at least 1; brief at least 10 characters; candidate limit between 1 and 25 (default 10); minimum minutes at least 0 (default 900); reference player ID optional.

**Response:** the structured requirements, the club context, the evidence-backed shortlist and the decision report.

### 10.3 Error envelope

All errors use a consistent JSON envelope with an error code, a message and optional details. Database paths, SQL and stack traces are omitted.

---

## 11. Web interface

The interface is a desktop-first analytics workspace with tablet responsiveness. It has six functional areas:

- **Overview:** dataset context and entry points.
- **Players:** search, filter and browse qualified players; open a player profile with percentile metrics and similar players; compare players side by side.
- **Teams:** browse teams, open a team profile with style classification, season metrics, match history and a club report; compare teams.
- **Matches:** browse and filter matches; open a match detail with lineups.
- **Scouting workspace:** role and weakness target lists, club diagnosis and the club report.
- **AI assistant:** select a club, enter a recruitment brief, and receive the four-part agent response, with candidate cards linking to player profiles.

The AI assistant displays the real response: recruitment requirements, club context, candidate evidence, ranked recommendations, trade-offs and data limitations. It does not invent agent progress, conversational memory or unsupported data. Conversations can be saved in the browser, but that history is local and is not sent to the model. The interface states the historical scope and the descriptive nature of the outputs on every relevant screen.

---

## 12. Evaluation and validation

### 12.1 Philosophy

Neither the similarity model nor the team-style model has ground truth. A "correct" similar player or a "correct" style label does not exist independently. The project therefore evaluates two things:

1. **Stability:** does the answer survive perturbations that should not change it?
2. **Face validity:** does the answer match known football reality?

Accuracy in the usual supervised sense is not claimed.

### 12.2 Data quality gate

The staging build runs hard checks on schema, uniqueness, referential integrity and football sanity. The build fails if any hard check breaks. This is the first line of defence: no analytical result can be built from data that violates the checks.

### 12.3 Similarity evaluation

- Match resampling: 81.2% top-10 retention (sd 0.7%).
- Minutes threshold: 98.0% at 900 minutes, 98.4% at 1200 minutes.
- Weight sensitivity: 91.7% retention with equal weights.

The overlap measurement excludes baseline recommendations that could no longer be returned, so it measures ranking stability rather than candidate-pool shrinkage.

### 12.4 Team-style evaluation

- *k* = 3 chosen on silhouette (0.276) and stability (ARI 1.000).
- Every random restart finds the same partition.
- Dropping a random 20% of features reproduces the partition at ARI 0.87.
- Face validity: possession, directness, pressing, Leicester's title profile and set-piece share all match expectations.

### 12.5 Agent evaluation

The automated tests cover:

- structured requirement extraction;
- ambiguous role handling;
- role-tool invocation and empty results;
- preservation of deterministic numerical evidence;
- filtering of invented candidate IDs;
- prompt compaction of the weakest player fields;
- provider default assignment and per-agent override;
- orchestration order;
- missing-key configuration errors;
- Groq structured request construction and strict schema;
- fenced-JSON parsing;
- Gemini provider availability;
- malformed response handling;
- request exception handling;
- log redaction of prompt, candidate evidence and API key;
- endpoint validation and missing-key error mapping.

These tests verify structure, preservation, fallback and error behaviour. They do not verify the literary quality of the generated prose.

---

## 13. Discussion: design trade-offs

### 13.1 Why DuckDB?

DuckDB provides fast analytical queries over Parquet and relational data without a server, which suits a read-only analytical workload and a single-file deployment. The full curated database is large because it holds raw events, but the deployed application database contains only the feature marts plus small match and lineup tables, so it is small. This makes deployment possible without redistributing raw event data.

### 13.2 Why a version-controlled analytical configuration?

Feature lists, weights, thresholds, cluster settings and weakness mappings are analytical choices, not implementation details. Keeping them in a version-controlled configuration makes the choices reviewable, reproducible and changeable without touching code. It also makes the methodology auditable: a reviewer can see exactly which features and weights produced a result.

### 13.3 Why stability rather than accuracy?

Unsupervised descriptive models have no ground truth. Stability testing is the honest alternative: if a result changes completely when a few matches are dropped, or when the model is restarted, it is not describing a stable structure. Face validity against known football provides the external check that code review cannot.

### 13.4 Why a deterministic-retrieval LLM architecture?

Letting an LLM retrieve and compute invites fabrication. Letting it only organise validated evidence preserves the analytical guarantees while still gaining the benefits of natural-language structuring and explanation. The three-stage design makes the boundary explicit and testable.

### 13.5 Why the descriptive stance?

A recruitment tool that implies quality, value or future performance would be making claims the data cannot support. The source has no age, contract, wage, injury or availability data, and one season cannot separate stable style from a single unusual campaign. The descriptive stance is therefore both an ethical choice and a methodological necessity.

---

## 14. Limitations and ethical considerations

### 14.1 Data limitations

- One league, one season: no cross-competition or cross-season normalisation.
- No dates of birth, so no age analysis.
- No wages, transfer value, contract, injury or availability data.
- Goalkeepers excluded.
- Small league: ranks out of 20 are coarse.
- Some source quirks are recorded rather than corrected.

### 14.2 Model limitations

- Similarity is profile similarity, not quality or tactical fit.
- Team context is not fully removed from player features.
- Role assignment can misrepresent hybrids.
- Sparse profiles are imputed to the role mean.
- Cosine ignores magnitude.
- Team style and team quality are entangled on the possession axis.
- Twenty teams is a small sample for clustering.
- Labels describe this population and should not be transferred without refitting.

### 14.3 LLM limitations

- No conversational memory.
- Prose quality is not automatically evaluated.
- Prompt constraints are not formal proofs.
- Provider latency and availability are external dependencies.
- The model could describe a supplied metric misleadingly; the interface therefore shows the evidence alongside the prose.

### 14.4 Ethical considerations

The subjects are professional footballers, and the outputs concern their on-pitch actions in publicly recorded matches. No personal data beyond name, club and position is processed, and no demographic attribute is used or inferred.

The realistic harm is **misuse of a score as a quality judgement** — a player being passed over because a number next to a better-known name looked low. The mitigations are:

- every similarity result carries its explanation and coverage;
- the descriptive framing appears on every page that shows a score;
- the interface states plainly that similarity is not quality;
- the LLM is forbidden to promise a signing or predict future performance;
- the report and interface distinguish strong, moderate and weak evidence.

Because the models have no ground truth, they cannot be audited for accuracy in the usual sense. Their output should be treated as a structured opinion about style, not a measurement.

---

## 15. Conclusion and future work

The project demonstrates that event-level football data can support role-aware stylistic similarity, data-driven team-style classification and a descriptive club-scouting layer, and that an LLM can be integrated into a recruitment workflow without being allowed to fabricate or compute analytics. The key architectural insight is the separation of **deterministic evidence production** from **LLM explanation and organisation**, enforced by structured output, identity whitelisting, rank normalisation, graceful fallback and explicit limitations.

Future work could include:

- multi-season and cross-league normalisation;
- goalkeeper-specific models;
- removal of team-context bias from player features;
- injury, contract and availability integration;
- a formal evaluation of LLM prose quality against analyst-written reports;
- interactive, memory-aware scouting conversations with explicit evidence provenance;
- a learned similarity metric validated against scout judgements, if such labels can be collected ethically.

Until then, the platform's value is its method: transparent features, explainable similarity, stability-tested clustering, and an LLM that knows its place.

---

## Appendix A — Glossary

| Term | Meaning |
|---|---|
| **Per-90** | A count normalised to ninety minutes: `count / minutes × 90` |
| **Winsorisation** | Clipping extreme values to a percentile boundary |
| **Z-score** | Standardisation to mean zero and unit standard deviation |
| **Weighted cosine similarity** | Cosine similarity after scaling features by the square root of their weights |
| **Coverage** | The share of a role's features actually present for a player |
| **PPDA** | Passes allowed per defensive action; lower means more aggressive pressing |
| **Field tilt** | Share of attacking-third possession, used as a territory measure |
| **Zone 14** | The central attacking pocket just outside the penalty area |
| **Halfspace** | The channel between the central strip and the wide area |
| **PCA** | Principal component analysis; linear dimensionality reduction |
| **k-means** | Partitional clustering into *k* groups |
| **Silhouette** | A cluster separation score |
| **Adjusted Rand index (ARI)** | Agreement between two partitions, corrected for chance |
| **Structured output** | Constraining a model to emit JSON matching a schema |
| **Retrieval-grounded generation** | Generating text only from retrieved, validated evidence |
| **Evidence strength** | The LLM's label of strong, moderate or weak support for a recommendation |

---

## Appendix B — Questions this report answers

**Q1. What is the overall goal of the project?**
To support evidence-led football recruitment by finding stylistically similar players, classifying team styles, diagnosing club squads, and producing an LLM-assisted recruitment report grounded in deterministic analytics.

**Q2. What dataset is used and why?**
StatsBomb Open Data, Premier League 2015/16: 380 matches, 1,313,773 events, 20 teams and 344 qualified outfield players. It was chosen for event depth — coordinates, pressures, carries, xG — which aggregated commercial data cannot provide. The trade-off is recency.

**Q3. What algorithm is used for player similarity?**
Weighted cosine similarity over winsorised, z-scored features within a role group. Filtering by role, minutes and coverage happens before scoring. Every result is explained by decomposing the weighted per-feature distance.

**Q4. Why weighted cosine and not Euclidean distance?**
Cosine measures profile shape — whether two players deviate from their role average in the same directions — which is the intended notion of stylistic similarity. Euclidean distance would let magnitude dominate.

**Q5. How are roles handled?**
StatsBomb's granular positions are collapsed into five outfield roles, and each player is assigned the role in which they played the most minutes. All standardisation, percentiles and filtering happen within role.

**Q6. How is team style modelled?**
Twenty-eight per-match style features are aggregated to season means, z-scored, reduced by PCA, and clustered with k-means. *k* is chosen on silhouette and stability. Labels are written only after inspecting centroids.

**Q7. How was *k* = 3 chosen?**
It had the best silhouette (0.276) and perfect stability (ARI 1.000) across 25 random restarts, and it is the smallest candidate, so no trade-off was needed. Dropping 20% of features reproduces it at ARI 0.87.

**Q8. How is the LLM used?**
In three specialised stages: parse the brief into structured requirements; improve the wording of strengths and trade-offs in an evidence-backed shortlist; and write a ranked decision report from supplied evidence. The LLM never computes numbers, never queries the database and never invents players.

**Q9. Exactly what is sent to the LLM?**
- Stage 1: the system instruction and the free-text brief.
- Stage 2: the system instruction, the deterministic shortlist as JSON, and the structured requirements as JSON.
- Stage 3: the system instruction, the brief, the structured requirements, the compacted club context, and the shortlist as JSON.

**Q10. What is *not* sent to the LLM?**
Raw events, database paths, SQL, credentials, API keys, unsupported personal data, and conversation history. Each request is stateless.

**Q11. How are hallucinations prevented?**
Deterministic analytics produce all numbers and identities; the LLM is instructed not to invent or alter them; structured output is enforced with JSON schemas; the decision report is filtered to a whitelist of candidate IDs; ranks are normalised; names are overwritten from evidence; and the scouting stage falls back to the deterministic shortlist on failure.

**Q12. How is structured output enforced?**
Through typed response schemas, provider-level constrained decoding where available (strict JSON schema for Groq, response schema and JSON MIME type for Gemini), and application-level parsing and validation.

**Q13. What happens if the LLM fails?**
A configuration error returns HTTP 503; a provider or response error returns HTTP 502. The scouting stage degrades gracefully to the deterministic shortlist. An empty shortlist bypasses the decision model entirely.

**Q14. Is there conversational memory?**
No. Each request is independent. The interface can save conversations in the browser, but that history is not sent to the model.

**Q15. How is the system evaluated?**
Through a blocking data-quality gate, stability tests for similarity (match resampling, minutes thresholds, weight sensitivity), stability and face validity for team clustering, and automated tests for the agent workflow. Accuracy is not claimed because there is no ground truth.

**Q16. What are the main limitations?**
One league and one season; no age, value, wage, contract, injury or availability data; goalkeepers excluded; team context not fully removed; style and quality entangled on the possession axis; twenty teams is a small clustering sample; the LLM's prose quality is not automatically evaluated.

**Q17. Why is the system descriptive rather than predictive?**
The data cannot support quality, value or future-performance claims, and the project deliberately refuses to imply them. The descriptive stance is both an ethical choice and a methodological necessity.

**Q18. Why three LLM stages instead of one prompt?**
Separation of concerns, deterministic retrieval between stages, independent validation, graceful degradation and auditability.

**Q19. What makes a similarity result explainable?**
The weighted per-feature distance is decomposed into the dimensions where players are closest and where they differ most, with raw values shown. A score can always be traced back to football.

**Q20. What is the role of the human in this system?**
The human sets scope and non-goals, chooses the dataset, decides what to build and what not to claim, and interprets the evidence. The system narrows a search and organises evidence; it does not make recruitment decisions.

---

## Appendix C — Suggested report figures and tables

If this document is used to build a formal report, the following figures and tables are recommended:

1. **Figure:** layered data pipeline (raw → staging → curated → feature marts → models).
2. **Figure:** system architecture (interface → API → analytics/LLM → database).
3. **Figure:** three-stage LLM orchestration sequence.
4. **Table:** dataset scale and scope.
5. **Table:** role groups and example features.
6. **Table:** similarity validation results.
7. **Table:** *k* selection table (silhouette, stability, smallest cluster).
8. **Table:** cluster labels with defining centroid evidence.
9. **Table:** what is sent to the LLM per stage.
10. **Table:** guardrails and their enforcement.
11. **Table:** limitations by module.
12. **Diagram:** example player similarity explanation (closest and most different features).
