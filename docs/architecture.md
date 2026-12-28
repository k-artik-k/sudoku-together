# Architecture

Sudoku Together runs on **Cloudflare Workers**. There is no separate backend server and no build step.

## System Diagram

```mermaid
flowchart LR
  User["Browser (HTML / CSS / JS)"] -->|Static files| Assets["Cloudflare Assets (./public)"]
  User -->|HTTP /api/*| Worker["Worker (src/index.js)"]
  User -->|WebSocket /ws?room=XXXX| Worker
  User -->|WebSocket /ws/queue| Worker
  User <-->|Peer-to-peer Audio| Peer["Friend Browser (WebRTC)"]
  Worker -->|"Read / Write SQL"| D1[("Cloudflare D1 (SQLite)")]
  Worker -->|"One instance per room code"| Room["Room Durable Object"]
  Worker -->|"One global instance"| MM["Matchmaker Durable Object"]
  MM -->|"POST /init-duel"| Room
  MM -->|"Balance check"| D1
  Room -->|"Escrow / Payout / Elo"| D1
```

## Main Parts

| Part | Files | Job |
| --- | --- | --- |
| Web UI | `public/index.html`, `addons.css`, `addons.js`, `skins.css`, `fx.js`, `squircle.css`, `squircle.js` | Shows lobby, boards, modals, sounds, skins, squircles, and Co-op voice chat |
| Shared Sudoku Engine | `public/sudoku.js` | Used by **both** the browser and the server to solve and generate puzzles |
| Worker Router | `src/index.js` | Routes `/api/*` HTTP calls, checks cookies, forwards WebSockets, and defines `Room` |
| Database & Auth | `src/db.js` | Guest sessions, coins, bonuses, shop, Elo math, streaks, leaderboard, history, dormant Google OAuth |
| 1v1 Duel Engine | `src/duel.js` | Runs authoritative 1v1 games inside `Room` when `mode === 'duel'` |
| Quick Match Queue | `src/matchmaker.js` | Pairs waiting players by `(stake, diff)` with an Elo window |
| Shop Catalog | `src/shop.js` | Holds skin/ink/fx prices, emote list, and Elo tier helpers |
| Migrations | `migrations/0001_init.sql`, `0002_engagement.sql`, `0003_freeze.sql` | Creates and updates D1 tables |

## Why This Design

- **One Durable Object per room code** means all moves inside one room run one at a time in order. Two players can never win the same duel at the exact same instant.
- **No build step** means `wrangler dev` and `wrangler deploy` stay fast and easy to read.
- **Co-op and 1v1 stay separate** inside `Room` (`attach()` vs `attachDuel()`), so changing 1v1 does not break Co-op voice chat or review screens.
- **WebRTC audio goes browser-to-browser.** The server only forwards tiny setup messages (`signal`).
