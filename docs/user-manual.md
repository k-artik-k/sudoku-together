# User Manual

## Top Bar (Lobby)

| Control | Purpose |
| --- | --- |
| `🪙 <balance>` | Opens **Wallet** (coins, Elo + tier, streak, Daily `+200`, Refill `+100` when `< 100`) |
| `🔥 <days>` | Active consecutive daily play streak (hidden when `0`) |
| `🛍️` | Opens **Shop** (`Skins`, `Inks`, `FX` — cosmetic only) |
| `🏆` | Opens **Leaderboard** (`Coins`, `Rank`, `Wins`, `Streak`) and **Hist** |
| `🔊` / `🔇` | Toggles Web Audio sound effects & mobile haptics |
| `<Avatar> <Name>` | Opens **Profile** (edit display name, view stats) |
| Theme button (sun/moon) | Toggles light/dark paper theme (persisted in `localStorage`) |

## Modes

### 1. Co-op (Default Tab)
Solve one shared 9×9 board live with 2–4 friends.
- **Create Room**: Pick player limit (`2`/`3`/`4`) and difficulty (`Easy`, `Med`, `Hard`, `Expert`), then click **Create Room**.
- **Join Room**: Enter any 4-letter code (or open an invite URL `?room=XXXX`). Entering a 1v1 duel code automatically opens the duel room instead.
- **Live features**: Each player has a distinct digit color and live cell selection ring; 5 hints per puzzle; unlimited mistakes; row/column/box completion glow; **Undo**; **New puzzle**; **Invite** (copies URL).

### 2. 1v1 Duel
Two separate boards with the **exact same puzzle**. You cannot see your opponent's digits or which cells they got wrong — only their blind **9×9 silhouette**, completion `%`, and mistake pips (`0/3`–`3/3`).

- **Stakes**: `Free`, `100`, `200`, `500`, `1000` coins. Winner takes the entire pot (zero fee). Stakes above your current balance are disabled.
- **Quick Match**: Choose stake + difficulty and click **Quick Match**. If someone else is waiting in the same tier, you pair immediately into a 3-2-1 countdown.
- **Private Duel**: Click **Create Private Duel**, share the 4-letter code or invite link. Once both players click **Accept / Ready**, stakes lock and the 3-2-1 countdown begins.
- **Practice vs Bot**: Click **Practice vs Bot** for a zero-risk local duel using the exact same blind silhouette UI, countdown, and 3-mistake rule.
- **Rules**:
  - 3-2-1 start countdown (board blurred until `GO`).
  - **No hints** in 1v1.
  - **Correct digits lock** so you cannot accidentally overwrite or erase them.
  - **3 mistakes = instant loss**. Wrong digits turn red and stay editable; re-entering the exact same wrong digit in the same cell does **not** count twice.
  - **Disconnect grace**: If you lose connection, the clock keeps running for **30 seconds**. Reconnecting within 30s resumes seamlessly; otherwise your opponent wins the pot.
  - **Rematch**: After each match, choose **Rematch** (same stake) or **2×** (double stake, enabled only when both players have enough coins and stake > 0).

### 3. Solo
Local single-player mode with zero coins risked or earned.
- Optional **3-mistake limit** toggle.
- 5 hints, **Undo**, timer, and automatic `localStorage` saving (`Resume` button appears on the Solo tab whenever an unfinished game exists).

## Notes Mode & Typography

- **Normal mode**: Entered digits and number pad buttons use crisp `Source Sans 3`. Given clues use `Lora` serif bold.
- **Notes mode ON**: Number pad switches to italic, muted `Architects Daughter` with a dashed accent border. Placed candidate notes inside cells use `Architects Daughter`.
- Entering a digit automatically clears matching notes from the same row, column, and 3×3 box.

## Wallet & Bonuses

- **Starting balance**: `1,000` coins (created automatically on first visit — no sign-up needed).
- **Daily Bonus**: `+200` coins once per UTC calendar day.
- **Emergency Refill**: `+100` coins when balance is strictly below `100`, on a 2-hour cooldown.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `1`–`9` | Place digit (or toggle note when Notes is ON) |
| `Shift` + `1`–`9` | Toggle note regardless of Notes mode |
| `N` | Toggle Notes mode ON/OFF |
| `Ctrl+Z` / `Cmd+Z` | Undo last move or note |
| `Backspace` / `Delete` / `0` | Erase cell digit or clear cell notes |
| Arrow keys | Move selected cell |
