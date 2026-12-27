-- Engagement & progression schema: Elo, daily play streak, cosmetics shop, daily puzzle

ALTER TABLE users ADD COLUMN elo INTEGER NOT NULL DEFAULT 1000;
ALTER TABLE users ADD COLUMN play_streak INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN best_play_streak INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN last_play_day TEXT;
ALTER TABLE users ADD COLUMN skin TEXT NOT NULL DEFAULT 'classic';
ALTER TABLE users ADD COLUMN ink TEXT NOT NULL DEFAULT 'olive';
ALTER TABLE users ADD COLUMN fx TEXT NOT NULL DEFAULT 'glow';

ALTER TABLE matches ADD COLUMN p0_elo_delta INTEGER NOT NULL DEFAULT 0;
ALTER TABLE matches ADD COLUMN p1_elo_delta INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS user_unlocks (
  user_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  unlocked_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, item_id)
);

CREATE TABLE IF NOT EXISTS daily_completions (
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  diff TEXT NOT NULL,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  mistakes INTEGER NOT NULL DEFAULT 0,
  completed_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, day)
);

CREATE INDEX IF NOT EXISTS idx_users_elo ON users(elo DESC, wins DESC);
CREATE INDEX IF NOT EXISTS idx_users_pstreak ON users(play_streak DESC, best_play_streak DESC);
