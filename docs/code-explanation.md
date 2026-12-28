# Code Explanation

Plain-English guide to every source file in the repository.

## Server (`src/`)

- **`src/index.js`**
  - Worker `fetch()` handler: checks cookies, strips spoofed `x-st-user-*` headers, routes `/ws`, `/ws/queue`, and all `/api/*` endpoints.
  - `Room` Durable Object:
    - Calls `attachDuel()` when `r.mode === 'duel'`.
    - Runs Co-op `attach()` otherwise: waiting lobby (`started: 0, t0: 0`), `start` message, clue-count check, 5-error limit, `erase`, `hint`, `new` (fixed room diff), `emote`, `voice_state`, WebRTC `signal` relay, and `mvp` counts in `snap()`.
    - Internal endpoints `/info` and `/init-duel` are called only by the Worker and `Matchmaker` (never public HTTP).
- **`src/db.js`**
  - Guest session cookie handling (`st_sid`, SHA-256 hashed in `sessions`).
  - Rate limit for new guest creation (`12/hr` per IP hash outside localhost).
  - Atomic D1 helpers: `claimDailyBonus`, `claimRefill`, `buyShopItem`, `equipShopItem`, `escrowDuel`, `settleDuel`, `refundDuel`, `recordPlayStreak`, `recordDailyCompletion`.
  - Queries: `getLeaderboard` (`coins`, `elo`, `wins`, `streak`) and `getMatchHistory`.
  - Dormant Google OAuth PKCE helpers (`startGoogleAuth`, `handleGoogleCallback`, `logoutSession`).
- **`src/duel.js`**
  - 1v1 state machine: `waiting` → `lobby` → `countdown` (`3.4s`) → `playing` → `done`.
  - `blindMask()`: turns a board into an 81-char `'0' | '1' | '2'` mask.
  - `startDuelRound()`: locks escrow, builds puzzle on server, resets boards, starts 30s grace timer for offline players.
  - `handleDuelMessage()`: handles `ready`, `set` (locked correct cells + `mistakeKeys` no double-count), `emote`, `forfeit`, `rematch`, and `leave`.
  - `recordTimeline()` & `computeLeadCrossSec()`: stores progress chart points and finds the last lead flip.
  - `handleDuelAlarm()`: ends countdown, settles 30s disconnect losses, cleans up empty rooms after 24h.
- **`src/matchmaker.js`**
  - One global `Matchmaker` Durable Object (`idFromName('global')`).
  - Keeps waiting queue WebSockets keyed by `userId` (stops self-matching).
  - Checks balances before joining and again before pairing.
  - Pairs within `±150` Elo for `8s`, then widens cleanly.
  - Calls `POST /init-duel` on a new `Room` DO (retries up to 6 times on code collision).
- **`src/shop.js`**
  - List of cosmetic items (`SHOP_ITEMS`), allowed emotes (`EMOTE_IDS`), `eloTier()`, and `calcEloDelta()`.

## Browser (`public/`)

- **`public/sudoku.js`** — Shared solver, exact-clue generator, FNV-1a + Mulberry32 PRNG, and `generateDaily()`.
- **`public/index.html`** — App markup, base styles, Co-op waiting lobby (`#coop-lobby`), Co-op board, WebRTC voice chat code, Match Review modal, and Co-op WebSocket client. Loads external stylesheets **after** `<style>` so design-system overrides always win.
- **`public/addons.css`** — Accessibility (`:focus-visible`, `prefers-reduced-motion`), unified flat/elevated buttons, 2-row Co-op header, Daily strip, collapsed `React` popover, Notes font switch, safe centering, 1v1 & Solo layouts, modals, and toasts.
- **`public/skins.css`** — Color overrides for shop skins (`matcha`, `blueprint`, `sakura`, `midnight`) and inks (`indigo`, `amber`, `crimson`, `teal`), rank tier badges, emote bubbles, progress chart, and shop grid.
- **`public/addons.js`** — Top bar, Wallet, Shop, Profile (Google UI hidden), Leaderboard & History, Daily strip & share card, Quick Match & Private 1v1 client, Practice vs Bot, Solo mode, Elo progress bar, keyboard shortcuts, and `stJoinByCode()`.
- **`public/fx.js`** — Web Audio sound generator, mobile vibration, mute toggle, and victory particle canvas burst.
- **`public/squircle.css` & `public/squircle.js`** — Standalone Apple-style continuous squircle system (native `corner-shape: squircle` + SVG superellipse fallback).
- **`public/favicon.svg`** — Squircle Sudoku icon.

## Config & Migrations

- **`wrangler.jsonc`** — Declares `ROOM`, `MATCHMAKER`, and `DB` bindings plus migrations `v1` (`Room`) and `v2` (`Matchmaker`).
- **`migrations/0001_init.sql` .. `0003_freeze.sql`** — D1 SQLite schema evolution.
- **`.dev.vars.example`** — Template for optional future Google OAuth secrets.
