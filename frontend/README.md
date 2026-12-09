# Football Intelligence Platform — Web Interface

The front end for the Football Intelligence Platform: a desktop-first analytics
workspace for exploring the historical StatsBomb Premier League 2015/16 dataset,
comparing players, inspecting team styles, and running the evidence-grounded
LLM recruitment assistant.

## Stack

- React 19 + TypeScript
- Vite 8
- Tailwind CSS 4
- React Router 7
- Recharts for charts
- Axios for API requests
- Lucide React for icons

## Running locally

Start the backend API first, from the backend directory:

```powershell
.\.venv\Scripts\python.exe -m uvicorn api.main:app --reload
```

The API listens on `http://127.0.0.1:8000`. Then, from this directory:

```bash
npm install
npm run dev
```

The development server runs on `http://localhost:5173` by default, which is also
the backend's default allowed CORS origin.

### API base URL

The client reads `VITE_API_BASE_URL` and falls back to
`http://127.0.0.1:8000/api/v1`:

```bash
# .env.local
VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1
```

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and build for production |
| `npm run preview` | Preview the production build |
| `npm run lint` | Run ESLint |

## Routes

| Route | Page |
|---|---|
| `/` | AI scouting assistant |
| `/overview` | Dataset overview |
| `/players` | Player search and filters |
| `/players/:playerId` | Player profile, percentiles and similar players |
| `/compare` | Player comparison |
| `/teams` | Team list |
| `/teams/:teamId` | Team profile, style, matches and club report |
| `/matches` | Match list and filters |
| `/matches/:matchId` | Match detail and lineups |
| `/workspace` | Scouting workspace: role and weakness targets |

## Behaviour and constraints

- **Historical data only.** The interface states the 2015/16 scope and never
  implies live or current-season coverage.
- **Descriptive outputs.** Similarity, ratings and rankings are presented as
  descriptive analytical indicators, not quality judgements or predictions.
- **AI assistant.** The assistant calls the backend agent endpoint and renders the
  real structured response: recruitment requirements, club context, candidate
  evidence, ranked recommendations, trade-offs and data limitations.
- **Local conversation history.** Saved scouting conversations live in the
  browser's `localStorage`; they are not persisted on the server and are not sent
  to the language model as conversational memory.
- **No authentication.** This is a local, single-user workspace. The backend API
  must be configured with an appropriate CORS origin if it is hosted elsewhere.
