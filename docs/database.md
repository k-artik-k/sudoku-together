# Database Schema (Cloudflare D1)

Defined in [migrations/0001_init.sql](../migrations/0001_init.sql) and [migrations/0002_engagement.sql](../migrations/0002_engagement.sql). Uses SQLite via Cloudflare D1 (`DB` binding).

## Tables

### `users`
Stores both guest and (future) linked Google accounts.
| Column | Type | Notes |
| --- | --- | --- |
| `id` | `TEXT PRIMARY KEY` | UUID |
| `name` | `TEXT NOT NULL` | Display name (max 18 chars) |
| `google_sub` | `TEXT UNIQUE` | Nullable Google subject ID |
| `email` | `TEXT` | Private; never exposed in leaderboard |
| `avatar_url` | `TEXT` | Optional HTTPS picture URL |
| `is_guest` | `INTEGER NOT NULL` | `1` = guest, `0` = linked account |
| `coins` | `INTEGER NOT NULL` | Default `1000`, **`CHECK (coins >= 0)`** |
| `wins`, `losses` | `INTEGER NOT NULL` | 1v1 match counts |
| `streak`, `best_streak` | `INTEGER NOT NULL` | Current and peak win streak |
| `last_daily_day` | `TEXT` | `YYYY-MM-DD` UTC of last `+200` claim |
| `last_refill_at` | `INTEGER NOT NULL` | Epoch ms of last `+100` refill |
| `elo` | `INTEGER NOT NULL` | Starts `1000`, `K=32` updated on every 1v1 |
| `play_streak`, `best_play_streak` | `INTEGER NOT NULL` | Consecutive UTC days finishing any board |
| `last_play_day` | `TEXT` | `YYYY-MM-DD` UTC of last completion |
| `skin`, `ink`, `fx` | `TEXT NOT NULL` | Equipped shop cosmetics |
| `created_at`, `updated_at` | `INTEGER NOT NULL` | Epoch ms |

### `user_unlocks` & `daily_completions`
- `user_unlocks (user_id, item_id, unlocked_at)` — owned cosmetic items (`PRIMARY KEY (user_id, item_id)`).
- `daily_completions (user_id, day, diff, duration_ms, mistakes, completed_at)` — daily puzzle solves (`PRIMARY KEY (user_id, day)`).

### `sessions`
| Column | Type | Notes |
| --- | --- | --- |
| `token_hash` | `TEXT PRIMARY KEY` | SHA-256 hex of raw `st_sid` cookie |
| `user_id` | `TEXT NOT NULL` | FK → `users(id) ON DELETE CASCADE` |
| `created_at`, `expires_at`, `last_seen` | `INTEGER NOT NULL` | 180-day TTL |

### `auth_states` & `rate_limits`
- `auth_states`: Short-lived (10 min) PKCE `code_verifier` + CSRF `state` + optional `link_user_id` for Google OAuth.
- `rate_limits`: Per-IP-hash hourly bucket limiting guest account creation (`12/hr` on non-localhost IPs).

### `matches`
One row per 1v1 round (including each rematch round).
- `id` (UUID), `room_code`, `mode` (`quick` | `private`), `diff`, `stake`, `pot`, `status` (`escrowed` | `settled` | `refunded`).
- `p0_id`, `p0_name`, `p1_id`, `p1_name`, `winner_id`, `reason` (`solved` | `mistakes` | `forfeit` | `disconnect` | `refund`).
- `duration_ms`, `p0_mistakes`, `p1_mistakes`, `created_at`, `settled_at`.

### `coin_ledger`
Append-only audit + idempotency table. Primary key format prevents any duplicate credit or debit:

| Reason | Deterministic `id` format | Delta |
| --- | --- | --- |
| `signup` | `signup:<userId>` | `+1000` |
| `daily` | `daily:<userId>:<YYYY-MM-DD>` | `+200` |
| `refill` | `refill:<userId>:<2hBucket>` | `+100` |
| `escrow` | `escrow:<matchId>:<userId>` | `-stake` |
| `payout` | `payout:<matchId>:<winnerId>` | `+pot` |
| `payout` (free match guard) | `settle:<matchId>` | `0` |
| `refund` | `refund:<matchId>:<userId>` | `+stake` |

## Indexes
- `idx_sessions_user` on `sessions(user_id)`
- `idx_users_coins` on `users(coins DESC, wins DESC)`
- `idx_users_wins` on `users(wins DESC, coins DESC)`
- `idx_users_streak` on `users(best_streak DESC, wins DESC)`
- `idx_matches_p0` / `idx_matches_p1` on `(p0_id|p1_id, settled_at DESC)`
- `idx_ledger_user` on `coin_ledger(user_id, created_at DESC)`
