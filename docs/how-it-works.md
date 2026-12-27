# How It Works

Deep dive into every mechanic and invariant in Sudoku Together.

## 1. Puzzle Generation & Solver (`public/sudoku.js`)

- `CLUES` defines target given counts: `{ easy: 40, medium: 33, hard: 28, expert: 24 }`.
- `solve(grid, limit, rnd)` uses backtracking with **bitmask constraint tracking** (`R`, `C`, `B` 9-bit masks per row, column, and 3×3 box) and **MRV (Minimum Remaining Values)** cell selection — picking the empty cell with fewest valid candidates first (breaking immediately when `candidates < 2`).
- `generate(diff)`:
  1. Seeds row 0 with a shuffled `1–9` permutation and calls `solve(sol, 1, true)` to create a full valid solution.
  2. Iterates shuffled cell indices `0..40` and removes **180° rotationally symmetric pairs** `(i, 80 - i)`.
  3. After each removal, calls `solve(copy, 2)` — if more than 1 solution exists, restores both cells. Stops once `clues <= CLUES[diff]`.
- In **Co-op**, the client generates the puzzle and the Worker verifies uniqueness via `solve(s, 1, false) === 1`.
- In **1v1 Duel**, the **server always generates the puzzle** inside `src/duel.js` so players cannot inject trivial or pre-solved boards to steal coins.

## 2. 1v1 Duel Lifecycle

```mermaid
stateDiagram-v2
  [*] --> waiting: Private create
  [*] --> lobby: Quick Match pair
  waiting --> lobby: Player 2 joins
  lobby --> countdown: Both ready / Quick Match auto-start (escrow locked)
  countdown --> playing: startAt reached (3.4s)
  playing --> done: Solved / 3 mistakes / Forfeit / 30s disconnect alarm
  done --> countdown: Both accept rematch (new escrow)
  done --> [*]: Players leave (idle alarm)
```

### Blind 9×9 Silhouette Privacy
On every broadcast, `duelSnap()` computes an 81-character string `opp.mask`:
- `'0'` — empty cell
- `'1'` — given clue (same for both players)
- `'2'` — filled by opponent (neutral: **does not distinguish right from wrong!**)

The server **never** transmits `solution`, `opp.values`, `opp.wrong`, or `opp.locked` to the opponent.

### 3-Mistake Limit & Locked Correct Digits
- Each player has `mistakeKeys` storing `cellIndex * 10 + digit`.
- Entering a wrong digit on cell `c` adds `c * 10 + v` to `mistakeKeys` and increments `mistakes`.
- Erasing and re-entering that exact same wrong digit on the same cell **does not** double-count.
- Entering a **different** wrong digit on the same cell counts as a new mistake.
- Reaching `3` mistakes immediately calls `finishDuel(opponent, 'mistakes')`.
- Entering the **correct** digit sets `locked[c] = 1`. The server silently rejects future `set` requests to any locked or given cell (so Undo and mis-taps can never break solved progress).

## 3. Atomic Coin Escrow & Settlement

Because D1 executes `db.batch()` inside a single SQLite transaction:

- **Escrow (`escrowDuel`)**:
  1. Inserts the `matches` row with `status = 'escrowed'` (fails if `matchId` already exists).
  2. For `stake > 0`, runs `UPDATE users SET coins = coins - stake WHERE id = ?` for **both** players. Because `users.coins` has **`CHECK (coins >= 0)`**, if *either* player lacks funds, SQLite aborts and rolls back the entire batch — nobody can ever be partially charged.
  3. Inserts two `coin_ledger` rows (`escrow:<matchId>:<userId>`).
- **Settlement (`settleDuel`)**:
  1. Checks `status === 'escrowed'` (returns immediately if already settled).
  2. Updates `matches` to `status = 'settled'`, recording winner, reason, duration, and mistakes.
  3. Inserts a deterministic idempotency row in `coin_ledger` (`payout:<matchId>:<winnerId>` for paid duels, `settle:<matchId>` for free duels). Duplicate settlement attempts hit the `PRIMARY KEY` constraint and roll back cleanly — double payouts are impossible.
  4. Credits winner `pot` (`stake * 2`), increments `wins` & `streak`, updates `best_streak`, and increments loser `losses` while resetting `streak = 0`.

## 4. 30-Second Disconnect Grace Timer

When a player's WebSocket closes during `countdown` or `playing`:
1. The server sets `offlineAt = now` and `disconnectDeadline = now + 30000` (match clock keeps running).
2. Calls `ctx.storage.setAlarm(earliestDeadline)`.
3. Clients show a live countdown badge (`24s`) on the opponent card.
4. If the player reconnects before the alarm fires, `disconnectDeadline` resets to `0`.
5. If the alarm fires while the player is still offline, `handleDuelAlarm()` settles the match via `finishDuel(other, 'disconnect')`.

## 5. Quick Match Pairing (`src/matchmaker.js`)

- A single global `Matchmaker` DO (`idFromName('global')`) holds active queue sockets in memory keyed by `userId`.
- Replacing an existing entry for the same `userId` stops one player from opening two tabs to match themselves.
- Every queue entry verifies `coins >= stake` in D1 on connect **and again** immediately before spawning a room.
- When 2 distinct users exist in the same `(stake, diff)` bucket, `Matchmaker` calls `POST https://internal/init-duel` on a fresh `Room` DO (retrying on 409 code collisions), locks escrow inside that room, starts the 3.4s countdown, and sends `{ t: 'matched', code }` to both players.

## 6. Daily & Emergency Refill Guards

- **Daily (`+200`)**: Uses deterministic ledger key `daily:<userId>:<YYYY-MM-DD>` plus `last_daily_day != today` check in one `db.batch()`. Concurrent double-clicks can only succeed once.
- **Refill (`+100`)**: Allowed only when `coins < 100` AND `now - last_refill_at >= 2h`, guarded by `WHERE coins < 100 AND last_refill_at <= cutoff` plus a 2-hour-bucketed ledger key.

## 7. Practice vs Bot

Runs 100% locally in `public/addons.js` using the exact same `#duel` screen, 3-2-1 countdown, blind silhouette renderer, Undo, Notes-aware pad, and 3-mistake limit. Bot pace varies by difficulty (`4.8s` Easy to `11s` Expert per fill, ±35% jitter) with an ~8% chance of simulating a mistake (capped at 2 so you can still win by solving).
