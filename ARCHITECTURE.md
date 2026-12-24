# Architecture

```mermaid
flowchart LR
  Client[Web client] -- REST --> API[Express API]
  Client <-- WebSocket --> Hub[WebSocket hub]
  Sim[Ball simulator] --> DB[(Postgres)]
  Sim --> Hub
  API --> DB
  Hub --> DB
  Sim --> AI[AI module]
  API --> AI
  AI --> LLM[Groq LLM]
```

One Node process serves the static client, the API, the hub and the simulator.

## Data model
| Table | Columns | Key |
|---|---|---|
| `balls` | match_id, seq, game, innings, over_no, ball_no, batter, bowler, runs, extras, legal, wicket, commentary | (match_id, seq) |
| `users` | id, email, name, password_hash, role | id, unique email |
| `predictions` | user_id, match_id, game, innings, over_no, bucket, points | one per fan per over |
| `chat` | id, match_id, name, text | id |

The scorecard is derived from balls, so there is no second copy of the score to drift.

## Reconnect and ordering
1. The client sends its last `seq`.
2. The hub registers the client first and queues any new live balls.
3. It reads every ball after `seq` from the database and sends them in order.
4. It then sends the queue. A ball at or below the last one sent is skipped.

## How the AI cannot invent numbers
- **Ask:** the model only returns an intent name from a fixed list. Code computes the figures and writes the sentence. Anything else is refused.
- **Commentary:** the model sees only bowler, batter and result. Any line containing a digit is dropped. This blocks invented figures, but not every invented descriptive detail.
- A failed or slow call never blocks the feed: each ball already has a template line.

## Trade-offs
| Choice | Gain | Cost |
|---|---|---|
| Single process, no Redis | Simple, free to host | Cannot scale out yet |
| Idle pause | Stays in free database hours | Match is not running when nobody is connected |
| Batch commentary | Fits small LLM quotas | AI line arrives a few balls late |
| Token in localStorage | No cookies or CSRF handling | Exposed if an XSS bug appeared; user text is only set with `textContent` |

## What breaks first at 100,000 fans
These are estimates; only 50 clients have been tested.
1. **Fan-out on one process:** every ball and chat message is sent to every socket in one loop, within one instance's memory and CPU.
2. **Reconnect storms:** each new socket runs its own database query.

Fixes: several hub instances behind a load balancer with Redis pub/sub, an in-memory cache of recent balls for replay, the simulator as a separate single worker, and shared rate limits in Redis.
