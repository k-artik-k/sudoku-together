# API & WebSocket Protocol

## HTTP Endpoints

All `/api/*` routes return `application/json` with `Cache-Control: no-store`. Authentication uses the `st_sid` `HttpOnly; SameSite=Lax` cookie (`Secure` on HTTPS).

| Method | Path | Body / Query | Response |
| --- | --- | --- | --- |
| `GET` | `/api/me` | — | Auto-creates Guest if missing. Returns `{ ok, user, googleConfigured, stakes }` |
| `POST` | `/api/profile` | `{ name }` | Sanitizes (max 18 chars), updates display name. Returns `{ ok, user }` |
| `POST` | `/api/bonus/daily` | — | Claims `+200` once per UTC day. Returns `{ ok, amount, user }` or `400` |
| `POST` | `/api/bonus/refill` | — | Claims `+100` if `coins < 100` and 2h cooldown passed. Returns `{ ok, amount, user }` or `400` |
| `GET` | `/api/leaderboard` | `?sort=coins\|elo\|wins\|streak` | Top 50 public players with `elo` + `tier` (no emails) |
| `GET` | `/api/history` | — | Last 30 settled 1v1 matches including `eloDelta` |
| `GET` | `/api/shop` | — | Catalog of Skins / Inks / FX + current `user` |
| `POST` | `/api/shop/buy` | `{ itemId }` | Atomically unlocks & equips cosmetic item (`CHECK (coins >= 0)`) |
| `POST` | `/api/shop/equip` | `{ itemId }` | Equips free or owned cosmetic item |
| `POST` | `/api/daily/complete` | `{ day, diff, durationMs, mistakes }` | Records daily puzzle solve & increments play streak |
| `POST` | `/api/streak/complete` | — | Increments consecutive daily play streak |
| `GET` | `/api/queue/counts` | — | Returns `{ ok, counts: { "100:medium": 1 }, total }` |
| `GET` | `/api/room/info` | `?code=XXXX` | Returns `{ ok, exists, mode, diff, stake?, kind?, phase?, full }` |
| `POST` | `/api/duel/create` | `{ diff, stake, name? }` | Creates private Duel `Room` DO. Returns `{ ok, code, diff, stake, user }` |
| `GET` | `/api/auth/google` | — | *(Dormant UI)* Starts Google OAuth PKCE redirect |
| `GET` | `/api/auth/google/callback` | `?code&state` | *(Dormant UI)* Completes OAuth, upgrades guest or switches account |
| `POST` | `/api/auth/logout` | — | Deletes session row and clears `st_sid` cookie |

## Public User Object

```json
{
  "id": "uuid",
  "name": "SwiftPanda42",
  "isGuest": true,
  "avatarUrl": null,
  "coins": 1000,
  "wins": 2,
  "losses": 1,
  "streak": 2,
  "bestStreak": 2,
  "canDaily": true,
  "canRefill": false,
  "refillReadyAt": 0
}
```

## WebSocket 1: Quick Match Queue (`/ws/queue?stake=<0|100|200|500|1000>&diff=<easy|medium|hard|expert>`)

- **Client → Server**: `{ t: 'ping' }`, `{ t: 'cancel' }`
- **Server → Client**:
  - `{ t: 'p' }` — pong
  - `{ t: 'q', stake, diff, count }` — live count waiting in your bucket
  - `{ t: 'matched', code, stake, diff }` — paired; connect to `/ws?room=<code>`
  - `{ t: 'e', m }` — validation or balance error

## WebSocket 2: 1v1 Duel Room (`/ws?room=XXXX`)

- **Client → Server**:
  - `{ t: 'ping' }`
  - `{ t: 'ready', on: true | false }` *(lobby)*
  - `{ t: 'set', c: 0..80, v: 0..9 }` *(playing)*
  - `{ t: 'forfeit' }` *(countdown | playing)*
  - `{ t: 'rematch', double: true | false }` *(done)*
  - `{ t: 'leave' }`
- **Server → Client**:
  - `{ t: 'dj', code, slot, kind }` — join ack
  - `{ t: 'ds', mode: 'duel', kind, code, diff, stake, pot, phase, round, you, now, startAt, doneAt, winner, reason, h2h, maxMistakes, puzzle, rematch, me, opp }`
    - `me` includes `values`, `locked`, `wrong`, `mistakes`, `coins`, `filled`, `totalEmpty`, `ready`, `on`.
    - `opp` includes **only** `mask` (81-char `'0'|'1'|'2'`), `filled`, `totalEmpty`, `mistakes`, `coins`, `ready`, `on`, `disconnectDeadline`, `left`.
  - `{ t: 'e', m, gone? }`

## WebSocket 3: Co-op Room (`/ws?room=XXXX`)

Original untouched protocol:
- **Client → Server**: `ping`, `create`, `join`, `sel`, `set`, `hint`, `new`, `leave`
- **Server → Client**: `p`, `j`, `s` (shared `puzzle`, `values`, `owners`, `wrong`, `players`, `t0`, `done`, `now`), `e`
