-- Sudoku Together D1 schema (v1): accounts, sessions, coins, 1v1 matches & leaderboard

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  google_sub TEXT UNIQUE,
  email TEXT,
  avatar_url TEXT,
  is_guest INTEGER NOT NULL DEFAULT 1,
  coins INTEGER NOT NULL DEFAULT 1000 CHECK (coins >= 0),
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  last_daily_day TEXT,
  last_refill_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_states (
  state TEXT PRIMARY KEY,
  code_verifier TEXT NOT NULL,
  link_user_id TEXT,
  return_to TEXT NOT NULL DEFAULT '/',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  mode TEXT NOT NULL,
  diff TEXT NOT NULL,
  stake INTEGER NOT NULL CHECK (stake >= 0),
  pot INTEGER NOT NULL CHECK (pot >= 0),
  status TEXT NOT NULL,
  p0_id TEXT NOT NULL,
  p0_name TEXT NOT NULL,
  p1_id TEXT NOT NULL,
  p1_name TEXT NOT NULL,
  winner_id TEXT,
  reason TEXT,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  p0_mistakes INTEGER NOT NULL DEFAULT 0,
  p1_mistakes INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  settled_at INTEGER
);

CREATE TABLE IF NOT EXISTS coin_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  match_id TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_users_coins ON users(coins DESC, wins DESC);
CREATE INDEX IF NOT EXISTS idx_users_wins ON users(wins DESC, coins DESC);
CREATE INDEX IF NOT EXISTS idx_users_streak ON users(best_streak DESC, wins DESC);
CREATE INDEX IF NOT EXISTS idx_matches_p0 ON matches(p0_id, settled_at DESC);
CREATE INDEX IF NOT EXISTS idx_matches_p1 ON matches(p1_id, settled_at DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_user ON coin_ledger(user_id, created_at DESC);
