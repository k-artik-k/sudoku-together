-- Earned streak freeze (1 granted per 7-day play streak, max 2 stored)
ALTER TABLE users ADD COLUMN streak_freezes INTEGER NOT NULL DEFAULT 0;
