# Database Schema (Cloudflare D1)

Uses SQLite on Cloudflare D1 (`DB` binding). Migrations live in `migrations/`:

1. `0001_init.sql` — Core tables (`users`, `sessions`, `auth_states`, `rate_limits`, `matches`, `coin_ledger`)
2. `0002_engagement.sql` — Elo, play streak, cosmetics, `user_unlocks`, `daily_completions`
3. `0003_freeze.sql` — Earned `streak_freezes` column on `users`

## Tables

### `users`
| Column | Type | Notes |
| --- | --- | --- |
| `id` | `TEXT PRIMARY KEY` | UUID |
| `name` | `TEXT NOT NULL` | Max 18 chars |
| `google_sub`, `email`, `avatar_url` | `TEXT` | Optional (dormant Google OAuth; email is private) |
| `is_guest` | `INTEGER NOT NULL` | `1` guest, `0` linked |
| `coins` | `INTEGER NOT NULL` | Default `1000`, **`CHECK (coins >= 0)`** |
| `wins`, `losses` | `INTEGER NOT NULL` | 1v1 win/loss totals |
| `streak`, `best_streak` | `INTEGER NOT NULL` | 1v1 win streak |
| `elo` | `INTEGER NOT NULL` | Default `1000` (updated on every 1v1) |
| `play_streak`, `best_play_streak` | `INTEGER NOT NULL` | Daily UTC completion streak |
| `streak_freezes` | `INTEGER NOT NULL` | Default `0`, max `2` earned |
| `last_play_day`, `last_daily_day` | `TEXT` | `YYYY-MM-DD` UTC |
| `last_refill_at` | `INTEGER NOT NULL` | Epoch ms |
| `skin`, `ink`, `fx` | `TEXT NOT NULL` | Equipped cosmetic keys |
| `created_at`, `updated_at` | `INTEGER NOT NULL` | Epoch ms |

### `sessions`
- `token_hash TEXT PRIMARY KEY` (SHA-256 of raw `st_sid` cookie)
- `user_id TEXT NOT NULL` → `users(id)` (`ON DELETE CASCADE`)
- `created_at`, `expires_at`, `last_seen` (180-day TTL)

### `matches`
- `id` (UUID PK), `room_code`, `mode` (`quick` | `private`), `diff`, `stake`, `pot`, `status` (`escrowed` | `settled` | `refunded`)
- `p0_id`, `p0_name`, `p1_id`, `p1_name`, `winner_id`, `reason`
- `duration_ms`, `p0_mistakes`, `p1_mistakes`, `p0_elo_delta`, `p1_elo_delta`, `created_at`, `settled_at`

### `coin_ledger`
Append-only safety ledger. Deterministic `id` stops double payments or double claims:

| Reason | Key (`id`) | Delta |
| --- | --- | --- |
| `signup` | `signup:<userId>` | `+1000` |
| `daily` | `daily:<userId>:<YYYY-MM-DD>` | `+200` |
| `refill` | `refill:<userId>:<2hBucket>` | `+100` |
| `shop` | `shop:<userId>:<itemId>` | `-price` |
| `escrow` | `escrow:<matchId>:<userId>` | `-stake` |
| `payout` | `payout:<matchId>:<winnerId>` | `+pot` |
| `payout` (free guard) | `settle:<matchId>` | `0` |
| `refund` | `refund:<matchId>:<userId>` | `+stake` |

### Other Tables
- `user_unlocks (user_id, item_id, unlocked_at)` — owned shop items (`PRIMARY KEY (user_id, item_id)`)
- `daily_completions (user_id, day, diff, duration_ms, mistakes, completed_at)` — solved daily boards (`PRIMARY KEY (user_id, day)`)
- `auth_states (state, code_verifier, link_user_id, return_to, created_at)` — short-lived OAuth CSRF/PKCE state
- `rate_limits (key, count, reset_at)` — hourly guest-creation limit per IP hash

## Indexes
- `idx_sessions_user`, `idx_users_coins`, `idx_users_wins`, `idx_users_streak`, `idx_users_elo`, `idx_users_pstreak`, `idx_matches_p0`, `idx_matches_p1`, `idx_ledger_user`.

## Durable Object Storage
Each `Room` Durable Object saves its live room JSON under key `'r'` in SQLite storage and sets an alarm for countdown end, 30s disconnect timeout, or 24h idle cleanup.
