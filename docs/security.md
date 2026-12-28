# Security Notes

Everything below reflects what is **actually in the code today**.

## What Is Protected

- **1v1 Cheating Prevention:** 1v1 puzzles are generated **only on the server**. `solution` is never sent to 1v1 clients. Opponent snapshots send only neutral `'0' | '1' | '2'` mask characters (never digits or error positions).
- **Atomic Coin Safety:** `users.coins` has `CHECK (coins >= 0)` inside SQLite. Both escrow and shop purchases run inside D1 `db.batch()` transactions, so partial charges cannot happen.
- **No Double Payouts / Double Claims:** `coin_ledger.id` uses deterministic primary keys (`payout:<matchId>:<winnerId>`, `daily:<userId>:<day>`, `shop:<userId>:<itemId>`). Duplicate calls roll back safely.
- **Session Cookies:** Tokens are 256-bit random values sent in `HttpOnly; SameSite=Lax` cookies (`Secure` on HTTPS). Only the **SHA-256 hash** is stored in D1.
- **Header Spoof Protection:** The Worker deletes incoming `x-st-user-id`, `x-st-user-name`, and `x-st-user-guest` headers before attaching D1-verified identity on WebSocket upgrades.
- **Input Cleaning & Allowlists:** Player names strip `<>` and control chars (max 18 chars). Emotes are checked against `EMOTE_IDS` with a `900ms` cooldown. Shop slots map through a fixed column map (`SLOT_COLUMN`).
- **Rate Limit:** New guest accounts are capped at `12/hour` per hashed IP on non-localhost requests.
- **Privacy:** Public leaderboards never return `email`, `google_sub`, or session tokens.

## Honest Gaps to Know

- **Co-op sends `solution` to clients:** The Co-op Match Review screen currently reads `S.solution` in the browser to score cells. That is fine for friendly Co-op, though it means a player using DevTools in Co-op could inspect the answer. (1v1 never sends `solution`.)
- **Co-op hints are capped client-side:** `hintsLeft = 5` is checked in the browser only; the Co-op server accepts `hint` messages until the board is solved. (1v1 has no hints at all.)
- **Guest coin farming:** Because guests are free and require no login, someone using different networks or waiting out the hourly rate limit could create guest accounts to play private coin duels. Coins are purely virtual (no real-money value).
- **Daily / Streak endpoints trust completion POSTs:** Solo and Daily run in the browser, so `POST /api/daily/complete` and `POST /api/streak/complete` trust the client report.
- **HTML escaping safety:** User names are escaped with `esc()`. SVG icon strings inside `public/addons.js` are static constants concatenated only with numeric values.
