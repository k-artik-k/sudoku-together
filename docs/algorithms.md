# Algorithms & Math

Simple explanation of every formula and algorithm used in the code.

## 1. Sudoku Solver (`public/sudoku.js`)

Uses **backtracking** with **bitmasks** and **MRV** (pick the hardest cell first):

- Each row `R[r]`, column `C[c]`, and 3×3 box `B[x]` is one 9-bit number. Bit `v` (`1 << v`) means digit `v` is already placed there.
- Valid digits for cell `i` are found with one bitwise formula:
  $$m = \neg(R_r \mid C_c \mid B_x) \ \& \ \text{0x3fe}$$
- **MRV:** Always pick the empty cell with the smallest count of valid digits. If a cell has `0` or `1` choice, stop scanning right away.
- Stops once `limit` solutions are found (`1` to solve, `2` to prove the puzzle has only one solution).

## 2. Exact-Clue Puzzle Generator (`public/sudoku.js`)

Target clue counts: `easy: 40`, `medium: 33`, `hard: 28`, `expert: 24`.

1. Try up to `12` fresh random boards.
2. Fill row 0 with shuffled digits `1..9`, then solve randomly (`solve(sol, 1, true, rng)`).
3. Shuffle all `81` cell positions and remove one cell at a time.
4. Keep the removal only if `solve(copy, 2) === 1` (unique solution).
5. Stop as soon as `clues === target`. If none of the 12 tries hits the exact count, return the closest one found (`best`).

## 3. Daily Seeded Random (`seededRandom` & `generateDaily`)

- Hashes the UTC date string (`"st-daily:YYYY-MM-DD"`) using **FNV-1a** (32-bit hash).
- Feeds that seed into **Mulberry32** PRNG so every browser worldwide creates the exact same Daily puzzle.
- Day number counts days since `2026-01-01` (`dailyNumber()`).
- Daily difficulty rotates across `['easy', 'medium', 'medium', 'hard', 'medium', 'hard', 'expert']` using `number % 7`.

## 4. Elo Rank Rating (`src/shop.js` & `src/db.js`)

Every player starts at `1000` Elo. On each finished 1v1 duel (including `Free`):

$$E_A = \frac{1}{1 + 10^{(R_B - R_A)/400}}$$

$$\Delta = \max(1,\ \text{round}(32 \times (1 - E_{\text{winner}})))$$

- Winner gains `+\Delta` (minimum `+1`). Loser loses `-\Delta` (Elo floor is `100`).
- **Tier bands:** `Bronze` (`< 950`), `Silver` (`950–1099`), `Gold` (`1100–1249`), `Master` (`1250–1399`), `GM` (`1400+`).

## 5. Co-op Match Review Score (`public/index.html`)

For each player after a Co-op match ends:

$$\text{score} = \max(0,\ (\text{filled} \times 100) - (\text{errors} \times 40) + \text{winnerBonus})$$

- `filled`: count of correct non-given cells owned by that player.
- `errors`: mistakes made by that player (max `5`).
- `winnerBonus`: `200` for the top filler(s), `0` for others.
- `accuracy`: `round(filled / (filled + errors) * 100)`.

## 6. Continuous Squircle Corners (`public/squircle.js`)

In fallback browsers without CSS `corner-shape: squircle`, each corner traces a superellipse curve:

$$\left|\frac{x}{a}\right|^n + \left|\frac{y}{b}\right|^n = 1 \quad (n = 4)$$

At each join with a straight side, both slope and curvature smoothly hit `0` (no sharp curve bump like ordinary CSS `border-radius`).

## 7. Streak Freeze Rule (`src/db.js`)

- Completing any board on the **same UTC day**: streak stays unchanged.
- Completing on the **next UTC day**: `play_streak + 1`.
- Missing **exactly 1 UTC day** with `streak_freezes > 0`: uses `1` freeze and continues `play_streak + 1`.
- Every time `play_streak` hits a multiple of `7`, grants `+1` freeze (max `2` stored).

## 8. Elo-Window Matchmaking (`src/matchmaker.js`)

Two players in the same `(stake, diff)` bucket match when:

$$|\text{Elo}_A - \text{Elo}_B| \le 150 \quad \text{OR} \quad \text{wait}_A \ge 8\text{s} \quad \text{OR} \quad \text{wait}_B \ge 8\text{s}$$
