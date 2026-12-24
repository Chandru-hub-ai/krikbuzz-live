# Krikbuzz Live

Real-time, mobile-first cricket match centre with AI. A simulator drives an always-on demo match (`demo`).

**Live:** https://krikbuzz-live-oqsx.onrender.com
(Free hosting: the first request after a quiet period can take up to a minute.)

## Test login
| Role | Email | Password |
|---|---|---|
| Fan | `fan@demo.krikbuzz.app` | `demo-fan-123` |

The admin account is created from the `ADMIN_EMAIL` and `ADMIN_PASSWORD` environment variables and is not published.

## Setup
Needs Node 20+ and PostgreSQL.

```bash
npm install
cp .env.example .env     # fill in the values
node --env-file=.env server.js
```

| Variable | Needed | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string |
| `JWT_SECRET` | recommended | signs login tokens |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | optional | creates the admin |
| `GROQ_API_KEY` | optional | AI features (`LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` for another OpenAI-compatible provider) |

## Tests
```bash
npm test                                      # unit tests
BASE_URL=http://localhost:3000 npm test       # plus API contract tests
node scripts/load.js http://localhost:3000    # 50 WebSocket clients
```
Measured with 50 clients, 0 missed balls in both runs. Local: 3 ms spread between the first and last client. Live link (from a GitHub Actions runner, 24 Dec): 11 balls, 267 ms worst spread. Spread is the gap between clients, not the delay from the server.

## API
| Method and path | Auth |
|---|---|
| `GET /api/health` | none |
| `POST /api/auth/signup`, `POST /api/auth/login` | none |
| `GET /api/matches`, `GET /api/matches/:id/balls?since=<seq>` | none |
| `WS /ws?matchId=demo&since=<seq>` | none |
| `POST /api/matches/:id/predictions` `{innings, over, bucket}` | fan |
| `GET /api/matches/:id/leaderboard`, `GET /api/matches/:id/chat` | none |
| `POST /api/matches/:id/chat` `{text}`, `POST /api/matches/:id/ask` `{question}` | fan |
| `POST /api/matches/:id/simulate` (bowls one ball) | admin |

`over` counts from 0, the same as `over_no` on each ball. Only the next over (or the first over of the second innings) is open.

## Feature status
| Requirement | Status |
|---|---|
| M1 Auth and roles | Done |
| M2 Live feed and scoreboard | Done |
| M3 Realtime and replay | Done |
| M4 Predictions and leaderboard | Done |
| M5 Chat, rate limit, moderation | Done. When the AI quota is used up, only the word filter runs |
| M6 Commentary | **Partial**: every ball gets a line, but AI-written lines stop at the daily free quota and templates are used |
| M6 Ask the match | Done, current game only |
| M7 Product quality | Responsive, loading/empty/error states, labels and live regions |
| G1, G2, bonus | Not built |

## Known limits
- The simulator pauses after 5 minutes with no viewers, to stay inside the free database hours. Any match request or WebSocket connection resumes it.
- Only the last 5 games of balls are kept.
- One server instance; rate limits are held in memory.
- No rate limit on login.

## AI usage log
| Where | How AI was used |
|---|---|
| Development (21-27 Dec) | Claude (Anthropic), through chat, wrote the application code, tests and these documents from the problem statement. I set up GitHub, Render, Neon and Groq, deployed, tested the live app and reported problems. |
| Runtime: commentary | Groq `openai/gpt-oss-20b` rewrites lines in batches of 6 balls |
| Runtime: Ask | `openai/gpt-oss-120b` only chooses which statistic is wanted; code calculates every number |
| Runtime: moderation | `openai/gpt-oss-120b` after a local word filter |
