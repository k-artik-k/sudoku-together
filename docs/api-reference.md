# API & WebSocket Reference

All `/api/*` responses are JSON with `Cache-Control: no-store`. Auth uses the `st_sid` `HttpOnly; SameSite=Lax` cookie (`Secure` on HTTPS).

## HTTP API

| Method | Path | Input | Response |
| --- | --- | --- | --- |
| `GET` | `/api/me` | — | Auto-creates guest if missing. Returns `{ ok, user, googleConfigured, stakes }` |
| `POST` | `/api/profile` | `{ name }` | Updates name (max 18 chars) |
| `POST` | `/api/bonus/daily` | — | Claims `+200` once per UTC day (`400` if claimed) |
| `POST` | `/api/bonus/refill` | — | Claims `+100` if `coins < 100` and 2h cooldown passed |
| `GET` | `/api/shop` | — | Returns `{ ok, items, user }` |
| `POST` | `/api/shop/buy` | `{ itemId }` | Atomically buys & equips cosmetic item |
| `POST` | `/api/shop/equip` | `{ itemId }` | Equips a free or owned item |
| `POST` | `/api/daily/complete` | `{ day, diff, durationMs, mistakes }` | Saves daily solve + updates play streak & freezes |
| `POST` | `/api/streak/complete` | — | Updates play streak & freezes |
| `GET` | `/api/leaderboard` | `?sort=coins\|elo\|wins\|streak` | Top 50 public players (no emails) |
| `GET` | `/api/history` | — | Last 30 settled 1v1 matches (includes `eloDelta`) |
| `GET` | `/api/queue/counts` | — | `{ ok, counts: { "0:medium": 1 }, total }` |
| `GET` | `/api/room/info` | `?code=XXXX` | `{ ok, exists, mode, diff, stake?, kind?, phase?, full }` |
| `POST` | `/api/duel/create` | `{ diff, stake, name? }` | Creates private 1v1 room (`{ ok, code, diff, stake, user }`) |
| `GET` | `/api/auth/google` | — | *(Dormant UI)* Starts Google OAuth PKCE redirect |
| `GET` | `/api/auth/google/callback` | `?code&state` | *(Dormant UI)* Finishes OAuth |
| `POST` | `/api/auth/logout` | — | Deletes session and clears `st_sid` |

## WebSocket 1: Queue (`/ws/queue?stake=<0|100|200|500|1000>&diff=<diff>`)

- **Send:** `ping`, `cancel`
- **Receive:** `p`, `q` (`{ stake, diff, count }`), `matched` (`{ code, stake, diff }`), `e` (`{ m }`)

## WebSocket 2: 1v1 Duel (`/ws?room=XXXX`)

- **Send:** `ping`, `ready` (`{ on }`), `set` (`{ c, v }`), `emote` (`{ id }`), `forfeit`, `rematch` (`{ double }`), `leave`
- **Receive:** `p`, `dj` (`{ code, slot, kind }`), `em` (`{ slot, name, id }`), `e` (`{ m, gone? }`), `ds` (game snapshot with `me`, blind `opp.mask`, `eloDelta`, `timeline`, `leadCrossSec`)

## WebSocket 3: Co-op Room (`/ws?room=XXXX`)

- **Send:** `ping`, `create` (`{ name, max, diff, puzzle }`), `join` (`{ name, code, pid? }`), `start` (host only, starts waiting lobby), `sel` (`{ c }`), `set` (`{ c, v }`), `erase` (`{ c }`), `hint` (`{ c }`), `new` (`{ puzzle }`), `emote` (`{ id }`), `voice_state` (`{ inVoice, muted }`), `signal` (`{ to, signal }`), `leave`
- **Receive:** `p`, `j` (`{ pid, code, name }`), `em` (`{ slot, name, id }`), `signal` (`{ from, signal }`), `e` (`{ m, taken?, gone? }`), `s` (`{ you, code, max, diff, gid, puzzle, values, owners, solution, wrong, mvp, started, hostSlot, players, t0, done, endReason, now }`)

## Internal Endpoints (Not Public)

- `Room` `/info` — used by Worker `GET /api/room/info`
- `Room` `/init-duel` (`POST`) — used by Worker `POST /api/duel/create` and `Matchmaker`
- `Matchmaker` `/counts` — used by Worker `GET /api/queue/counts`
