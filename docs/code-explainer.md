# Code Explainer

File-by-file walkthrough of the entire codebase.

## `wrangler.jsonc`
- `main`: `src/index.js`
- `assets.directory`: `./public` (served automatically before hitting the Worker except `/ws`, `/ws/queue`, and `/api/*`).
- `durable_objects.bindings`: `ROOM` (`Room` class) and `MATCHMAKER` (`Matchmaker` class).
- `d1_databases`: `DB` binding pointing at `sudoku-together` with `migrations_dir: "migrations"`.
- `migrations`: `v1` creates SQLite storage for `Room`; `v2` creates SQLite storage for `Matchmaker`.

## `migrations/0001_init.sql`
Defines 6 tables and 7 indexes (`users`, `sessions`, `auth_states`, `rate_limits`, `matches`, `coin_ledger`). The critical invariant is `coins INTEGER NOT NULL DEFAULT 1000 CHECK (coins >= 0)`, which makes D1 batch escrows rollback atomically if either player lacks coins.

## `public/sudoku.js`
Shared ES module imported identically by the browser and the Cloudflare Worker:
- `CLUES`: `{ easy: 40, medium: 33, hard: 28, expert: 24 }`.
- `solve(g, limit, rnd)`: Backtracking solver with bitmask constraints and MRV heuristic. Stops as soon as `limit` solutions are found; leaves the solved board inside `g`.
- `generate(diff)`: Builds a randomized solved grid, then removes 180°-symmetric pairs while verifying `solve(copy, 2) === 1`.

## `src/db.js`
D1 data-access & auth layer:
- **Session security**: `randomToken()` -> `HttpOnly; SameSite=Lax` cookie (`st_sid`) -> only `sha256Hex(token)` is stored in `sessions.token_hash`. `Secure` is added automatically on HTTPS.
- **Guest auto-provisioning**: `ensureSessionUser()` returns an existing user or creates a new guest with `1,000` starting coins and a `signup:<id>` ledger row. Non-localhost IPs are rate-limited to `12` new guests per hour via `rate_limits`.
- **Bonuses**: `claimDailyBonus()` (`+200`, UTC day key) and `claimRefill()` (`+100` when `< 100`, 2h cooldown bucket). Both use atomic `db.batch()` with unique `coin_ledger.id` keys to prevent double claims.
- **Escrow / Settlement / Refund**: `escrowDuel()`, `settleDuel()`, `refundDuel()` handle paid and free 1v1 matches atomically.
- **Leaderboard & History**: `getLeaderboard()` strips `email` and `google_sub`. `getMatchHistory()` computes `won`, `coinDelta`, and opponent metadata per user.
- **Dormant Google OAuth**: `startGoogleAuth()` + `handleGoogleCallback()` implement PKCE (`S256`) + CSRF state + guest-upgrade-vs-existing-account-switch. Currently unlinked from UI per product choice.

## `src/duel.js`
Authoritative 1v1 Duel engine executed inside `Room` DO when `r.mode === 'duel'`:
- `createPrivateDuelState()` / `createQuickDuelState()`: Initializes match state (`waiting` for private rooms, `lobby` for quick match before auto-start).
- `blindMask(puzzle, values)`: Produces the 81-char `'0' | '1' | '2'` string (`empty | given | neutral filled`).
- `duelSnap(r, youSlot, socks)`: Projects state for one specific player; strips `solution` and all opponent digits/errors.
- `startDuelRound(host, stakeOverride)`: Calls `escrowDuel()`, generates a fresh puzzle **server-side**, sets `startAt = now + 3400`, resets both players, starts 30s grace timer for any player not yet connected, saves & broadcasts.
- `handleDuelMessage(host, me, m, say)`: Handles `ready`, `set` (enforcing locked cells, `mistakeKeys` no-double-count, 3-mistake loss, solved win), `forfeit`, `rematch` (`same` or `double`), and `leave`.
- `finishDuel(host, winnerSlot, reason)`: Calls `settleDuel()`, updates `h2h`, refreshes balances, broadcasts final snapshot.
- `handleDuelAlarm(host)`: Promotes `countdown -> playing`, expires 30s offline grace timers into `disconnect` losses, and deletes idle rooms after 24h.

## `src/matchmaker.js`
Global `Matchmaker` Durable Object (`idFromName('global')`):
- Tracks active WebSocket entries in memory keyed by `userId` (preventing self-matching).
- Re-checks both balances in D1 right before pairing.
- Calls `POST https://internal/init-duel` on a fresh `Room` DO (up to 6 retries on 409 collisions).
- Broadcasts live bucket waiting counts (`{ t: 'q', stake, diff, count }`) and emits `{ t: 'matched', code }` on pairing.

## `src/index.js`
Worker entry point + `Room` DO class:
- Strips any spoofed `x-st-user-*` headers on `/ws` and `/ws/queue`, replacing them with cookie-verified values from D1.
- Exposes all `/api/*` endpoints.
- `Room` DO routes internal `/info` and `/init-duel`, switches between `attachDuel()` (when `r.mode === 'duel'`) and the untouched original `attach()` Co-op handler.

## `public/squircle.css` & `public/squircle.js`
Reusable Apple-style continuous squircle geometry library (see [Design System](./design-system.md)). Zero app dependencies.

## `public/index.html`
- Preserves the entire original Co-op HTML, CSS, and WebSocket client untouched inside `[data-pane="coop"]` and `#g`.
- Adds `#top-bar`, `#mode-tabs` (`Co-op` default | `1v1 Duel` | `Solo`), `[data-pane="1v1"]`, `[data-pane="solo"]`, `#duel`, `#solo`, `#modal-root`, `#toasts`, and Co-op **Undo** (`undoStack` + `Ctrl+Z`).
- Routes Join codes through `window.stJoinByCode` so Co-op and Duel codes work from either input.

## `public/addons.css` & `public/addons.js`
- **Notes mode typography switch**: `#pad.notes-on` / `.pad.notes-on` flips pad digits to italic muted `Architects Daughter` with dashed borders.
- **Modals & Toasts**: Replaces browser `alert()` / `confirm()`.
- **Wallet, Profile, Leaderboard**: Connects to `/api/*` (Google button intentionally hidden).
- **1v1 Duel Client**: Manages queue socket, duel socket, clock skew, 3-2-1 blurred countdown, blind 9×9 silhouette rendering, Undo (skipping server-locked cells), rematch buttons, and local **Practice vs Bot**.
- **Solo Client**: Local-only puzzles with optional 3-mistake toggle, 5 hints, Undo, and `localStorage.soloSave` persistence.
- **Squircles**: Calls `initSquircles()` on boot.
