# How It Works

Step-by-step look at every main flow inside the app.

## 1. App Startup

1. The browser loads `public/index.html`, styles (`squircle.css`, `addons.css`, `skins.css`), and `public/addons.js`.
2. `addons.js` starts squircles (`initSquircles()`), reads mute state, renders the Daily strip, and calls `GET /api/me`.
3. If the visitor has no `st_sid` cookie, the server creates a new **guest** row in D1 with `1,000` coins and `1,000` Elo, saves a hashed session token, and sets the `HttpOnly` cookie.
4. The UI shows the coin balance, streak (if `> 0`), equipped skin/ink, and player name.
5. If the URL has `?room=XXXX`, the client checks `GET /api/room/info?code=XXXX` and joins the Co-op or 1v1 screen automatically.

## 2. Co-op Room Flow

1. Host picks name, max players (`2–4`), and difficulty, then clicks **Create Room**.
2. Browser builds a puzzle with `generate(diff)` and sends `{ t: 'create', ... }` over `/ws?room=XXXX`.
3. Server checks that the puzzle has the exact right clue count and exactly 1 solution.
4. Server saves the room with `started: 0, t0: 0`. Everyone waits in `#coop-lobby`. Moves are ignored while waiting.
5. Friends join with the code or invite URL. Voice chat and emotes work immediately.
6. Host clicks **Start** → sends `{ t: 'start' }` → server sets `started = 1` and `t0 = Date.now()`.
7. On every wrong cell, that player's `errors` rises by 1. At `5`, they spectate. When everyone active hits `5` (or when every cell matches `solution`), `r.done` is set and the **Match Review** modal opens.
8. When solved, the browser calls `POST /api/streak/complete` to update the daily play streak.

## 3. 1v1 Duel Flow

1. **Private Duel:** Host calls `POST /api/duel/create`. Room waits in `phase: 'waiting'`. When Player 2 joins, phase becomes `'lobby'`. When both click **Accept / Ready**, escrow locks and countdown starts.
2. **Quick Match:** Both players open `/ws/queue?stake=...&diff=...`. `Matchmaker` checks balances and pairs players within `±150` Elo (or any Elo after 8s waiting). It calls `POST /init-duel` on a fresh `Room` DO, locks escrow right away, starts countdown, and sends `{ t: 'matched', code }` to both browsers.
3. **Countdown (`3.4s`):** Server generates the puzzle (`solution` stays strictly on the server). Clients blur the board until `GO`.
4. **Playing:** Each player edits only their own board (`p.values`). Correct cells lock (`p.locked[c] = 1`). Wrong cells increment `p.mistakes` once per `(cell, digit)` pair. Every snapshot sends the opponent only a neutral `mask` string (`'0'`, `'1'`, `'2'`) — never digits or error spots.
5. **Disconnect Grace (`30s`):** When a WebSocket closes mid-match, the room sets `disconnectDeadline = now + 30000` and schedules a Durable Object alarm. Reconnecting clears it. If the alarm fires first, the absent player loses (`reason: 'disconnect'`).
6. **Finish & Settlement:** First to solve (or opponent hitting `3` mistakes, forfeiting, or disconnecting) triggers `settleDuel()`. D1 atomically pays out `pot`, updates `wins`/`losses`/`streak`, applies `K=32` Elo, updates daily play streak, and records `timeline` checkpoints for the post-match chart.
7. **Rematch:** Both players can agree on the same stake or double (`2×`) if both have enough coins, or Quick Match players can click **Next Match**.

## 4. Daily Puzzle & Solo Flow

- **Daily:** Browser runs `generateDaily(todayUTC)` using a seeded random generator. Everyone gets the exact same board. Winning saves completion locally and calls `POST /api/daily/complete`, which records the day and updates the play streak.
- **Solo:** Runs 100% in the browser. Saves board state, notes, mistakes, hints, and timer into `localStorage.soloSave`. Winning calls `POST /api/streak/complete`. Zero coins change.

## 5. Shop & Streak Freeze Flow

- **Shop:** Clicking **Buy** calls `POST /api/shop/buy`. D1 checks `coins >= price` inside an atomic batch, inserts into `user_unlocks`, records a negative `coin_ledger` row, subtracts coins, and equips the item.
- **Streak Freeze:** Every 7 consecutive UTC play days gives `+1` freeze (max `2`). If you miss **1** UTC day and have at least 1 freeze, the next completion consumes 1 freeze and keeps your streak going.
