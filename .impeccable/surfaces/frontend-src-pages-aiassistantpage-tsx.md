---
version: 1
slug: "frontend-src-pages-aiassistantpage-tsx"
primary_target: "frontend/src/pages/AIAssistantPage.tsx"
related_targets: ["frontend/src/pages/OverviewPage.tsx","frontend/src/pages/PlayersPage.tsx","frontend/src/pages/TeamsPage.tsx","frontend/src/pages/ScoutingWorkspacePage.tsx","frontend/src/pages/MatchesPage.tsx","frontend/src/index.css"]
---

# Surface brief — whole application redesign

Scope: every route of the Football Intelligence Platform (AI Assistant, Overview, Players, Teams, Scouting workspace, Matches, profiles, comparison). Mode: Operate. Audience: professional scouts and recruitment analysts at desks in mixed light. Job: explore/filter/compare historical 2015/16 evidence fast and trust what the numbers say. Constraint: all functionality, routes, data and copy behaviour preserved; only the visual world changes. This replaces the incumbent "conventional dark analytics, restrained teal" commitment in PRODUCT.md at the user's explicit request.

## Direction contract

- **THESIS:** A night match under floodlights, not a grey admin console: the screen feels like the stadium board at 8pm — deep green dark, floodlight-white type, one signal colour that means "look here". Refuses the category default of neutral charcoal panels with a single muted accent.
- **OWN-WORLD:** Racing-green grounds tinted from one hue family, warm white-green text, signal amber reserved for primary action, selection, live emphasis and the signature figure. Barlow body with Barlow Condensed display/labels (the broadcast-scoreboard voice scouts already read daily), tabular figures. Hairline seams instead of shadows; destructive actions isolated with empty space.
- **STORY:** The scout lands, chooses a club or player, filters, and reads evidence the way a scoreboard reads: team and player names monumental, figures large and tabular, one amber signal per view saying what matters now.
- **FIRST VIEWPORT:** Existing shell, restated in the new world: deep-green sidebar with amber active destination, condensed uppercase brand, topbar as a stadium board band; main area opens with a condensed uppercase page title and oversized tabular stat figures with amber units.
- **FORM:** Replacement world for the whole application; assigned grounded direction, position 4 of 7. seed:8a73981fb33dc244
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Raises kept from declined challengers: hairline-seam panels and isolated destructive actions (developer-console challenger, declined); one-message-per-band monumental legibility for navigation and section bands (Schiphol challenger, competitive alternate, clothes not borrowed). Verdicts: developer console declined; vertical video feed declined; ticket wallet declined; botanical folio declined; exposure record declined; Schiphol wayfinding competitive alternate.
