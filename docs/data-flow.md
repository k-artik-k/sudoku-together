# Data Flow

This page shows how data moves through **Sudoku Together**.

## 1. 1v1 Move & Blind Progress Flow

```mermaid
sequenceDiagram
  participant A as Player A Browser
  participant W as Worker (src/index.js)
  participant R as Room DO (src/duel.js)
  participant D as D1 Database
  participant B as Player B Browser

  A->>W: WS { t: 'set', c: 12, v: 7 } + Cookie
  W->>D: Check st_sid cookie -> userId
  W->>R: Forward move with verified headers
  R->>R: Check cell not locked & check against solution
  R->>R: Record timeline [sec, f0, f1]
  alt Solved or 3 mistakes
    R->>D: Atomic settleDuel() batch (payout, Elo, streak)
  end
  R-->>A: Full board snapshot (values, locked, wrong, opp.mask)
  R-->>B: Blind snapshot (B's board + neutral opp.mask only)
```

## 2. Coin Escrow Flow (1v1 Start)

1. Both players agree to `stake` (`0`, `100`, `200`, `500`, or `1000`).
2. `Room` calls `escrowDuel()` in `src/db.js`.
3. D1 runs one SQLite batch:
   - Insert `matches` row with `status = 'escrowed'`.
   - Subtract `stake` from both players (`CHECK (coins >= 0)` stops the whole batch if either player is short).
   - Write two `coin_ledger` rows (`escrow:<matchId>:<userId>`).
4. After the match ends, `settleDuel()` writes one `payout:<matchId>:<winnerId>` row (so double payouts cannot happen) and adds `pot = stake * 2` to the winner.

## 3. Co-op Voice Signaling Flow

- Audio does **not** pass through the server.
- Browsers connect peer-to-peer with WebRTC using Google STUN servers (`stun.l.google.com:19302` and `stun1.l.google.com:19302`).
- The server only passes small JSON messages (`voice_state` and `signal` SDP/ICE packets) through the Co-op `Room` DO.

## 4. Local Browser Storage

| Key | Saved data |
| --- | --- |
| `localStorage.theme` | `'light'` or `'dark'` |
| `localStorage.nm` | Last display name |
| `localStorage.sess` | Co-op room `{ code, pid }` for reconnect |
| `localStorage.soloSave` | Active Solo board, notes, mistakes, hints, timer |
| `localStorage.stDailyDone` | Today's Daily completion summary |
| `localStorage.stMute` | `'1'` when muted |
| `localStorage.stLastStake` | Last selected 1v1 stake |
| `st_sid` cookie (`HttpOnly`) | Guest session token (hashed before storing in D1) |
