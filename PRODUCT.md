# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Professional football scouts, recruitment analysts, and club recruitment staff
exploring player and team evidence to support recruitment work.

## Product Purpose

The Football Intelligence Platform exposes football analytics for the historical
StatsBomb Premier League 2015/16 dataset. It supports player discovery and
comparison, team-style exploration, match research, and evidence-led scouting.
The interface must clearly identify the data as historical and never imply
current-season or live coverage.

## Positioning

Player similarity is role-aware and accompanied by feature-level evidence.
Team-style classifications are grounded in the project's existing analytics.
Results are descriptive analytical indicators, not predictions of player
quality, future performance, or match outcomes.

## Brand Commitment

Use the Floodlit Scoreboard world: a night match under floodlights. Deep
racing-green grounds tinted from one hue family, floodlight-white type, and
signal amber reserved for primary action, selection, and the figure that
matters now. Barlow for body text; Barlow Condensed (uppercase, tracked) for
display, navigation, headings and scoreboard figures. Hairline seams instead
of shadows; destructive actions isolated by empty space. Bold but
professional: the world lends colour, type, density and the scoreboard-band
signature, never the layout or controls, which stay familiar product
components. Hudl is the supplied craft reference only; do not copy its
branding or imply unsupported features. (This commitment replaced the earlier
conventional dark-analytics/teal direction at the owner's request; the full
system is recorded in DESIGN.md.)

## Operating Context

Users need efficient player and team exploration, filtering, comparison, match
research, candidate rankings, and readable club reports. The primary working
surface is desktop, with tablet responsiveness.

## Capabilities and Constraints

- The existing FastAPI API provides dataset overview; player and match statistics;
  team season, match, and style data; player comparisons and similarity; club
  scouting reports; role-based and team-weakness candidate rankings; and a
  multi-provider (Groq/Gemini, independently configurable) three-agent
  recruitment workflow.
- Similarity and ranking outputs must show underlying metrics wherever available
  and must not be presented as predictions or player-quality judgements.
- The AI Assistant calls `POST /api/v1/agents/scout`. Its display of recruitment
  requirements, candidate evidence and rankings must follow the real response;
  it must not invent agent progress, conversational memory or unsupported data.
- Do not imply support for shortlist persistence, individual-player narrative
  reports, live data, or predictive analytics; these capabilities are not
  exposed by the API.
- Preserve existing analytics and business logic. The frontend consumes the
  FastAPI API and does not create new scouting algorithms.

## Evidence on Hand

- Historical StatsBomb Premier League 2015/16 dataset and existing DuckDB-backed
  API are in `backend/`.
- The committed sample database covers 380 matches, 344 qualified players and
  20 teams, derived from 1,313,773 events; the app database exposes feature
  marts and dataset counts rather than raw event records.
- Existing feature engineering, similarity, clustering, and scouting modules
  are the source of analytical results.

## Product Principles

- Keep every analytical result traceable to real metrics and evidence.
- Make the historical dataset and coverage clear throughout the experience.
- Prioritize fast, focused workflows for professional recruitment work.
- Respect the semantics and limitations of each metric and model.
- Never fabricate data or imply unsupported capabilities.

## Accessibility & Inclusion

Use semantic HTML, keyboard-operable controls, visible focus states, sufficient
contrast, and accessible chart labels. Prioritize a desktop-first experience
that remains usable on tablets.
