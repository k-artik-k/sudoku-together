# Architecture

Sudoku Together runs entirely on **Cloudflare's edge platform** with zero build step and zero external databases.

## System Topology

```mermaid
flowchart LR
  Browser["Browser (./public static assets)"] -->|HTTP /api/*| Worker["Cloudflare Worker (src/index.js)"]
  Browser -->|WS /ws?room=XXXX| Worker
  Browser -->|WS /ws/queue| Worker
  Worker -->|"SQL (atomic batch)"| D1[("Cloudflare D1 (SQLite)")]
  Worker -->|"idFromName(code)"| RoomDO["Room Durable Object (coop | duel)"]
  Worker -->|"idFromName('global')"| MM["Matchmaker Durable Object"]
  MM -->|"POST /init-duel"| RoomDO
  RoomDO -->|"escrow / settle / balances"| D1
  MM -->|"balance checks"| D1
```

## Components

| Layer | File(s) | Responsibility |
| --- | --- | --- |
| Static Frontend | `public/index.html`, `addons.css`, `addons.js`, `squircle.css`, `squircle.js` | Lobby shell, Co-op board, 1v1 Duel & Bot UI, Solo mode, Wallet, Leaderboard, modals/toasts, continuous squircle runtime |
| Shared Sudoku Core | `public/sudoku.js` | Imported by **both** browser (Co-op, Solo, Bot) and Worker (`Room` DO puzzle verification & server-side 1v1 generation) |
| Worker Router | `src/index.js` | Routes static assets (via Cloudflare `assets`), `/api/*` REST endpoints, `/ws` upgrades (verifying session cookies), `/ws/queue` upgrades |
| Auth & Ledger | `src/db.js` | Guest sessions (`HttpOnly`, SHA-256 hashed), rate limiting, daily/refill bonuses, atomic D1 escrow/settlement/refund, leaderboard/history, dormant Google OAuth PKCE flow |
| 1v1 Engine | `src/duel.js` | Authoritative 1v1 state machine, blind silhouette masking, 3-mistake tracker, locked correct digits, 30s alarm-based disconnect grace timer, rematch negotiation |
| Matchmaker | `src/matchmaker.js` | Single global Durable Object queueing players by `(stake, diff)`, verifying live balances, allocating collision-free 4-letter codes, spawning `Room` DO duels |
| Database | `migrations/0001_init.sql` | Cloudflare D1 schema (`users`, `sessions`, `auth_states`, `rate_limits`, `matches`, `coin_ledger`) |

## Key Design Decisions

1. **Co-op Isolation**: The `Room` DO stores `mode: 'duel'` for 1v1 rooms and leaves existing Co-op rooms completely untouched (separate WebSocket handlers, separate message types, zero regressions).
2. **Header Spoof Protection**: On every WebSocket upgrade, the Worker explicitly deletes incoming `x-st-user-id`, `x-st-user-name`, and `x-st-user-guest` headers before attaching cookie-verified values from D1.
3. **Single-Threaded Consistency**: Each 4-letter room code maps deterministically to one `Room` DO instance (`idFromName(code)`). That guarantees move ordering, win races, and alarm timeouts execute sequentially per room with no distributed locks.
4. **Zero Build Step**: Native ES modules in both `src/` and `public/` keep local dev (`wrangler dev`) and deploys (`wrangler deploy`) instantaneous.
5. **Dormant Google OAuth**: The backend OAuth PKCE routes (`/api/auth/google`, `/api/auth/google/callback`, `/api/auth/logout`) remain implemented and ready while the frontend button is hidden until desired.
