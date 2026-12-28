# Features

Every feature listed below is **built and working in the current source code**.

## 1. Co-op Mode (2–4 Players)
- **Waiting Lobby:** New private rooms wait at `0:00` until the host clicks **Start**. No one gets a head start while friends join.
- **Tap-to-Copy Code:** Clicking the big 4-letter code copies it. **Invite** copies the full join URL (`/?room=XXXX`).
- **Shared Board:** Everyone plays the same puzzle. Each player gets their own color and a live focus box around the cell they picked.
- **5-Mistake Elimination:** Each wrong entry adds `+1` to that player's mistake count. At `5/5`, that player becomes a spectator. If every active player hits `5/5`, the match ends.
- **Fixed Room Difficulty:** New puzzles inside a Co-op room always keep the room's chosen difficulty.
- **Voice Chat (WebRTC):** Players can join, mute, or leave live peer-to-peer audio inside the room. A green outline highlights whoever is speaking.
- **Hints & Undo:** 5 client-side hints per puzzle, Undo (`Ctrl+Z`), Erase (removes wrong entries or clears notes).
- **Match Review & MVP:** When the game ends, a Review modal shows accuracy bar, cells placed, errors, and points (`100 * cells - 40 * errors + 200` for winner). The bottom banner also shows MVP pills.
- **Quick Reactions:** `React` button opens `GG`, `Nice`, `Close!`, `Again!` bubbles.

## 2. 1v1 Duel Mode
- **Quick Match:** Pairs two online players with the same `(stake, diff)`. Tries to match within `±150` Elo for `8` seconds, then widens to anyone in that bucket.
- **Private Duel:** Share a 4-letter code. Both players see the stake and difficulty and click **Accept / Ready** to lock coins and start.
- **Practice vs Bot:** Plays locally with zero coins risked using the same 1v1 screen, countdown, and blind mini-board.
- **3-2-1 Countdown:** Board stays blurred until `GO`.
- **Blind 9×9 Silhouette:** Opponent card shows empty, given, and neutral-filled cells only. It never shows digits or which cells are wrong.
- **Live Lead Chip:** Shows `+N`, `-N`, or `=` compared to opponent filled cells.
- **Rules:** Server builds the puzzle. No hints. Correct digits lock so you cannot break them. `3` mistakes = instant loss. Repeating the exact same wrong digit in the same cell does not count twice.
- **30-Second Disconnect Timer:** If a player loses Wi-Fi, the clock keeps running for 30 seconds. If they do not return, the other player wins.
- **Rematch & Next Match:** Propose **Rematch** (same stake) or **2×** (double stake, disabled if either player lacks coins). Quick Match winners/losers also get a **Next Match** button to re-queue fast.
- **Post-Match Chart:** Mini line graph comparing your filled cells vs your opponent over time, marking when the lead changed.

## 3. Daily Puzzle & Solo Mode
- **Daily Strip on Lobby:** One click from the home screen to play today's puzzle (`Daily #NNN`), the same board for everyone on that UTC day.
- **Share Card:** Copies a short score text with emoji grid (`#NNN · diff · time · mistakes/3`).
- **Solo Mode:** Pick any difficulty, optional 3-mistake limit, 5 hints, Undo, and automatic `localStorage` save so you can resume later. Zero coins earned.

## 4. Notes Font & Fast Input
- **Notes Typography:** Given clues use `Lora` serif. Normal entered digits and pad buttons use `Source Sans 3`. When Notes is ON, pad buttons switch to italic, smaller, muted `Architects Daughter` with a dashed border.
- **Auto Note Clear:** Placing a digit removes that note from the same row, column, and 3×3 box.
- **Fast Mode (`⚡ Fast`):** Tap a digit on the pad to pick it, then tap cells quickly to place or toggle notes.

## 5. Coins, Shop, Ranks & Streaks
- **Auto Guest Profile:** First visit creates a guest user with `1,000` virtual coins (`st_sid` `HttpOnly` cookie). No password or sign-up.
- **Bonuses:** Daily bonus (`+200` once per UTC day) and emergency refill (`+100` when balance `< 100`, 2-hour cooldown).
- **Cosmetic Shop (`Skins`, `Inks`, `FX`):** Spend coins on visual items only (zero pay-to-win). Buying an item unlocks and equips it right away.
- **Elo Rank Tiers:** Starts at `1000`. Updates on every 1v1 duel (even `Free`). Tiers: `Bronze`, `Silver`, `Gold`, `Master`, `GM`. Includes a progress bar toward the next tier.
- **Daily Play Streak & Freeze:** Completing any board (Co-op win, 1v1, Daily, or Solo) counts for today's UTC day. Every 7-day streak earns `+1` Streak Freeze (max `2`), which auto-saves your streak if you miss 1 day.
- **Leaderboard & History:** Sort top 50 by `Coins`, `Rank` (Elo), `Wins`, or `Streak`, and view your last 30 duels.

## 6. Sound, Haptics, Themes & Squircles
- **Sound Pack & Haptics:** Built-in Web Audio tones (click, note, combo climb, digit complete, row/col/box clear, mistake, countdown, win/loss) and mobile vibration. Mute toggle saved locally.
- **Victory Effects:** `Glow`, `Ink Burst`, or `Gold` confetti canvas burst.
- **Light & Dark Theme:** Follows system setting by default and saves your toggle in `localStorage`.
- **Squircle Design System:** Smooth Apple-style corners across all cards, buttons, inputs, chips, boards, and modals.
