// D1 database helpers: guest/Google auth, sessions, coins, atomic escrow/settlement,
// Elo ratings, daily play streaks, cosmetic coin shop, daily completions & leaderboard.

import { SHOP_ITEMS, FREE_DEFAULT_IDS, findShopItem, eloTier, calcEloDelta } from './shop.js';

export const STAKES = [0, 100, 200, 500, 1000];
export const STARTING_COINS = 1000;
export const DAILY_BONUS = 200;
export const REFILL_AMOUNT = 100;
export const REFILL_THRESHOLD = 100;
export const REFILL_COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 hours
export const SESSION_COOKIE = 'st_sid';
const SESSION_TTL_MS = 180 * 864e5; // 180 days
const AUTH_STATE_TTL_MS = 10 * 60 * 1000;
const MAX_GUEST_CREATIONS_PER_HOUR = 12;

const ADJ = 'Swift Brave Cosmic Lucky Mellow Fuzzy Jolly Clever Nimble Quirky Sunny Mighty Witty Zesty'.split(' ');
const NOUN = 'Panda Otter Falcon Tiger Koala Fox Llama Gecko Owl Moose Lynx Badger Heron Bison'.split(' ');
const pick = a => a[Math.random() * a.length | 0];

export const randomGuestName = () => pick(ADJ) + pick(NOUN) + (10 + Math.random() * 90 | 0);

export function cleanName(raw, fallback = '') {
  const s = String(raw || '').replace(/[<>\x00-\x1f\x7f]/g, '').trim().slice(0, 18);
  return s || fallback || randomGuestName();
}

export async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function base64Url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomToken(len = 32) {
  const b = new Uint8Array(len);
  crypto.getRandomValues(b);
  return base64Url(b);
}

export const utcDay = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);
const prevUtcDay = (ms = Date.now()) => utcDay(ms - 864e5);

export function isHttpsRequest(req) {
  try { return new URL(req.url).protocol === 'https:'; } catch { return true; }
}

export function parseCookies(req) {
  const out = {};
  const hdr = req.headers.get('Cookie') || '';
  for (const part of hdr.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function makeSessionCookie(token, secure, maxAgeSec = Math.floor(SESSION_TTL_MS / 1000)) {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie(secure) {
  return makeSessionCookie('', secure, 0);
}

export function json(data, status = 200, extraHeaders = {}) {
  const h = new Headers(extraHeaders);
  if (!h.has('Content-Type')) h.set('Content-Type', 'application/json; charset=utf-8');
  h.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(data), { status, headers: h });
}

function nextPlayStreak(row, now = Date.now()) {
  const today = utcDay(now);
  const freezes = Math.max(0, Number(row?.streak_freezes || 0));
  if (row?.last_play_day === today) {
    const cur = Number(row.play_streak || 1);
    return { playStreak: cur, bestPlayStreak: Math.max(cur, Number(row.best_play_streak || 0)), streakFreezes: freezes, today };
  }
  const cont = row?.last_play_day === prevUtcDay(now);
  const missedOne = row?.last_play_day === utcDay(now - 2 * 864e5);
  let next = 1;
  let nextFreezes = freezes;
  if (cont) {
    next = Number(row?.play_streak || 0) + 1;
  } else if (missedOne && freezes > 0 && Number(row?.play_streak || 0) > 0) {
    // Auto-consume 1 earned streak freeze if exactly 1 UTC day was missed
    next = Number(row.play_streak) + 1;
    nextFreezes = freezes - 1;
  }
  // Earn 1 freeze every 7 consecutive days (max 2 stored)
  if (next > 0 && next % 7 === 0 && nextFreezes < 2) nextFreezes++;
  return { playStreak: next, bestPlayStreak: Math.max(next, Number(row?.best_play_streak || 0)), streakFreezes: nextFreezes, today };
}

export function publicUser(row, extras = {}, now = Date.now()) {
  if (!row) return null;
  const today = utcDay(now);
  const lastRefill = Number(row.last_refill_at || 0);
  const refillReadyAt = row.coins < REFILL_THRESHOLD ? lastRefill + REFILL_COOLDOWN_MS : 0;
  const elo = Number(row.elo ?? 1000);
  const freezes = Math.max(0, Number(row.streak_freezes || 0));
  const missedOne = row.last_play_day === utcDay(now - 2 * 864e5);
  const activePlayStreak =
    row.last_play_day === today || row.last_play_day === prevUtcDay(now) || (missedOne && freezes > 0)
      ? Number(row.play_streak || 0)
      : 0;
  return {
    id: row.id,
    name: row.name,
    isGuest: !!row.is_guest,
    avatarUrl: row.avatar_url || null,
    coins: Number(row.coins),
    wins: Number(row.wins || 0),
    losses: Number(row.losses || 0),
    streak: Number(row.streak || 0),
    bestStreak: Number(row.best_streak || 0),
    elo,
    tier: eloTier(elo),
    playStreak: activePlayStreak,
    bestPlayStreak: Number(row.best_play_streak || 0),
    streakFreezes: freezes,
    skin: row.skin || 'classic',
    ink: row.ink || 'olive',
    fx: row.fx || 'glow',
    unlocks: extras.unlocks || FREE_DEFAULT_IDS,
    daily: extras.daily || null,
    canDaily: row.last_daily_day !== today,
    canRefill: row.coins < REFILL_THRESHOLD && now >= refillReadyAt,
    refillReadyAt,
  };
}

export async function getUserExtras(db, userId) {
  if (!db || !userId) return { unlocks: FREE_DEFAULT_IDS, daily: null };
  const today = utcDay();
  const [ul, dl] = await Promise.all([
    db.prepare('SELECT item_id FROM user_unlocks WHERE user_id = ?').bind(userId).all(),
    db.prepare('SELECT day, diff, duration_ms, mistakes FROM daily_completions WHERE user_id = ? AND day = ?').bind(userId, today).first(),
  ]);
  const unlocks = [...new Set([...FREE_DEFAULT_IDS, ...(ul.results || []).map(r => r.item_id)])];
  const daily = dl ? { day: dl.day, diff: dl.diff, durationMs: Number(dl.duration_ms), mistakes: Number(dl.mistakes) } : null;
  return { unlocks, daily };
}

export async function getFullPublicUser(db, row) {
  if (!row) return null;
  const extras = await getUserExtras(db, row.id);
  return publicUser(row, extras);
}

export async function getUserById(db, userId) {
  if (!db || !userId) return null;
  return db.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first();
}

export async function getSessionUser(req, env) {
  if (!env.DB) return null;
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token || token.length < 16) return null;
  const hash = await sha256Hex(token);
  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT u.* FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`
  ).bind(hash, now).first();
  if (!row) return null;
  env.DB.prepare('UPDATE sessions SET last_seen = ? WHERE token_hash = ? AND last_seen < ?')
    .bind(now, hash, now - 3600e3).run().catch(() => {});
  return row;
}

async function checkRateLimit(db, key, limit, windowMs) {
  const now = Date.now();
  const existing = await db.prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?').bind(key).first();
  if (!existing || now >= existing.reset_at) {
    await db.prepare(
      'INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = ?'
    ).bind(key, now + windowMs, now + windowMs).run();
    return true;
  }
  if (existing.count >= limit) return false;
  await db.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
  return true;
}

async function issueSession(db, userId, secure) {
  const token = randomToken(32);
  const hash = await sha256Hex(token);
  const now = Date.now();
  await db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen) VALUES (?, ?, ?, ?, ?)'
  ).bind(hash, userId, now, now + SESSION_TTL_MS, now).run();
  return makeSessionCookie(token, secure);
}

export async function createGuestSession(req, env, preferredName = '') {
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  if (ip !== 'local' && ip !== '127.0.0.1' && ip !== '::1') {
    const ipHash = (await sha256Hex(ip)).slice(0, 16);
    const hour = Math.floor(Date.now() / 3600e3);
    const allowed = await checkRateLimit(env.DB, `guest:${ipHash}:${hour}`, MAX_GUEST_CREATIONS_PER_HOUR, 3600e3);
    if (!allowed) return { ok: false, status: 429, error: 'Rate limit exceeded' };
  }
  const id = crypto.randomUUID();
  const name = cleanName(preferredName);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO users (id, name, is_guest, coins, elo, created_at, updated_at) VALUES (?, ?, 1, ?, 1000, ?, ?)'
    ).bind(id, name, STARTING_COINS, now, now),
    env.DB.prepare(
      'INSERT INTO coin_ledger (id, user_id, delta, reason, match_id, created_at) VALUES (?, ?, ?, ?, NULL, ?)'
    ).bind(`signup:${id}`, id, STARTING_COINS, 'signup', now),
  ]);
  const user = await getUserById(env.DB, id);
  const setCookie = await issueSession(env.DB, id, isHttpsRequest(req));
  return { ok: true, user, setCookie };
}

export async function ensureSessionUser(req, env, preferredName = '') {
  const existing = await getSessionUser(req, env);
  if (existing) return { ok: true, user: existing, setCookie: null };
  return createGuestSession(req, env, preferredName);
}

export async function updateUserName(db, userId, rawName) {
  const name = cleanName(rawName);
  await db.prepare('UPDATE users SET name = ?, updated_at = ? WHERE id = ?').bind(name, Date.now(), userId).run();
  return getUserById(db, userId);
}

export async function recordPlayStreak(db, userId) {
  const row = await getUserById(db, userId);
  if (!row) return null;
  const now = Date.now();
  const { playStreak, bestPlayStreak, streakFreezes, today } = nextPlayStreak(row, now);
  if (row.last_play_day !== today) {
    await db.prepare(
      'UPDATE users SET play_streak = ?, best_play_streak = ?, streak_freezes = ?, last_play_day = ?, updated_at = ? WHERE id = ?'
    ).bind(playStreak, bestPlayStreak, streakFreezes, today, now, userId).run();
  }
  return getUserById(db, userId);
}

export async function recordDailyCompletion(db, userId, { day, diff, durationMs, mistakes }) {
  const now = Date.now();
  const safeDay = /^\d{4}-\d{2}-\d{2}$/.test(String(day || '')) ? day : utcDay(now);
  await db.prepare(
    `INSERT OR IGNORE INTO daily_completions (user_id, day, diff, duration_ms, mistakes, completed_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(userId, safeDay, String(diff || 'medium').slice(0, 12), Math.max(0, Math.floor(durationMs || 0)), Math.max(0, mistakes | 0), now).run();
  return recordPlayStreak(db, userId);
}

export async function claimDailyBonus(db, userId) {
  const now = Date.now();
  const day = utcDay(now);
  const ledgerId = `daily:${userId}:${day}`;
  try {
    const res = await db.batch([
      db.prepare(
        'UPDATE users SET coins = coins + ?, last_daily_day = ?, updated_at = ? WHERE id = ? AND (last_daily_day IS NULL OR last_daily_day != ?)'
      ).bind(DAILY_BONUS, day, now, userId, day),
      db.prepare(
        'INSERT INTO coin_ledger (id, user_id, delta, reason, match_id, created_at) SELECT ?, id, ?, ?, NULL, ? FROM users WHERE id = ? AND last_daily_day = ? AND updated_at = ?'
      ).bind(ledgerId, DAILY_BONUS, 'daily', now, userId, day, now),
    ]);
    if (!res[0].meta.changes) return { ok: false, error: 'Claimed' };
  } catch {
    return { ok: false, error: 'Claimed' };
  }
  return { ok: true, amount: DAILY_BONUS, user: await getUserById(db, userId) };
}

export async function claimRefill(db, userId) {
  const now = Date.now();
  const cutoff = now - REFILL_COOLDOWN_MS;
  const bucket = Math.floor(now / REFILL_COOLDOWN_MS);
  const ledgerId = `refill:${userId}:${bucket}`;
  try {
    const res = await db.batch([
      db.prepare(
        'UPDATE users SET coins = coins + ?, last_refill_at = ?, updated_at = ? WHERE id = ? AND coins < ? AND last_refill_at <= ?'
      ).bind(REFILL_AMOUNT, now, now, userId, REFILL_THRESHOLD, cutoff),
      db.prepare(
        'INSERT INTO coin_ledger (id, user_id, delta, reason, match_id, created_at) SELECT ?, id, ?, ?, NULL, ? FROM users WHERE id = ? AND last_refill_at = ?'
      ).bind(ledgerId, REFILL_AMOUNT, 'refill', now, userId, now),
    ]);
    if (!res[0].meta.changes) return { ok: false, error: 'Locked' };
  } catch {
    return { ok: false, error: 'Locked' };
  }
  return { ok: true, amount: REFILL_AMOUNT, user: await getUserById(db, userId) };
}

// --- Cosmetic Coin Shop ---
const SLOT_COLUMN = { skin: 'skin', ink: 'ink', fx: 'fx' };

export async function buyShopItem(db, userId, itemId) {
  const item = findShopItem(itemId);
  if (!item) return { ok: false, error: 'Unknown item' };
  if (item.price === 0) return equipShopItem(db, userId, itemId);
  const col = SLOT_COLUMN[item.slot];
  if (!col) return { ok: false, error: 'Invalid slot' };

  const now = Date.now();
  try {
    await db.batch([
      db.prepare('INSERT INTO user_unlocks (user_id, item_id, unlocked_at) VALUES (?, ?, ?)').bind(userId, item.id, now),
      db.prepare(`UPDATE users SET coins = coins - ?, ${col} = ?, updated_at = ? WHERE id = ?`).bind(item.price, item.key, now, userId),
      db.prepare(
        'INSERT INTO coin_ledger (id, user_id, delta, reason, match_id, created_at) VALUES (?, ?, ?, ?, NULL, ?)'
      ).bind(`shop:${userId}:${item.id}`, userId, -item.price, 'shop', now),
    ]);
    return { ok: true, user: await getUserById(db, userId), item };
  } catch {
    const owned = await db.prepare('SELECT 1 FROM user_unlocks WHERE user_id = ? AND item_id = ?').bind(userId, item.id).first();
    if (owned) return equipShopItem(db, userId, itemId);
    return { ok: false, error: 'Insufficient coins' };
  }
}

export async function equipShopItem(db, userId, itemId) {
  const item = findShopItem(itemId);
  if (!item) return { ok: false, error: 'Unknown item' };
  const col = SLOT_COLUMN[item.slot];
  if (!col) return { ok: false, error: 'Invalid slot' };
  if (item.price > 0) {
    const owned = await db.prepare('SELECT 1 FROM user_unlocks WHERE user_id = ? AND item_id = ?').bind(userId, item.id).first();
    if (!owned) return { ok: false, error: 'Locked' };
  }
  await db.prepare(`UPDATE users SET ${col} = ?, updated_at = ? WHERE id = ?`).bind(item.key, Date.now(), userId).run();
  return { ok: true, user: await getUserById(db, userId), item };
}

export async function escrowDuel(db, { matchId, roomCode, mode, diff, stake, p0, p1 }) {
  if (!p0?.id || !p1?.id || p0.id === p1.id) return { ok: false, error: 'Invalid players' };
  const s = Math.floor(Number(stake));
  if (!Number.isFinite(s) || s < 0) return { ok: false, error: 'Invalid stake' };
  const pot = s * 2;
  const now = Date.now();

  const stmts = [
    db.prepare(
      `INSERT INTO matches (id, room_code, mode, diff, stake, pot, status, p0_id, p0_name, p1_id, p1_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'escrowed', ?, ?, ?, ?, ?)`
    ).bind(matchId, roomCode, mode, diff, s, pot, p0.id, cleanName(p0.name, 'Player 1'), p1.id, cleanName(p1.name, 'Player 2'), now),
  ];

  if (s > 0) {
    stmts.push(
      db.prepare('UPDATE users SET coins = coins - ?, updated_at = ? WHERE id = ?').bind(s, now, p0.id),
      db.prepare('UPDATE users SET coins = coins - ?, updated_at = ? WHERE id = ?').bind(s, now, p1.id),
      db.prepare(
        'INSERT INTO coin_ledger (id, user_id, delta, reason, match_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).bind(`escrow:${matchId}:${p0.id}`, p0.id, -s, 'escrow', matchId, now),
      db.prepare(
        'INSERT INTO coin_ledger (id, user_id, delta, reason, match_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).bind(`escrow:${matchId}:${p1.id}`, p1.id, -s, 'escrow', matchId, now),
    );
  }

  try {
    await db.batch(stmts);
    return { ok: true, pot };
  } catch {
    const existing = await db.prepare('SELECT status, pot FROM matches WHERE id = ?').bind(matchId).first();
    if (existing && existing.status === 'escrowed') return { ok: true, pot: existing.pot, alreadyEscrowed: true };
    const [u0, u1] = await Promise.all([getUserById(db, p0.id), getUserById(db, p1.id)]);
    if (u0 && u0.coins < s) return { ok: false, error: `${u0.name}: ${s} needed` };
    if (u1 && u1.coins < s) return { ok: false, error: `${u1.name}: ${s} needed` };
    return { ok: false, error: 'Escrow failed' };
  }
}

export async function settleDuel(db, { matchId, winnerId, loserId, reason, durationMs, p0Mistakes, p1Mistakes }) {
  const row = await db.prepare('SELECT * FROM matches WHERE id = ?').bind(matchId).first();
  if (!row) return { ok: false, error: 'Match not found' };
  if (row.status !== 'escrowed') return { ok: true, alreadySettled: true, match: row, eloDelta: [Number(row.p0_elo_delta || 0), Number(row.p1_elo_delta || 0)] };

  const [uWin, uLose] = await Promise.all([getUserById(db, winnerId), getUserById(db, loserId)]);
  const winElo = Number(uWin?.elo ?? 1000);
  const loseElo = Number(uLose?.elo ?? 1000);
  const winDelta = Math.max(1, calcEloDelta(winElo, loseElo, 1));
  const loseDelta = -winDelta;
  const p0EloDelta = row.p0_id === winnerId ? winDelta : loseDelta;
  const p1EloDelta = row.p1_id === winnerId ? winDelta : loseDelta;

  const now = Date.now();
  const winSt = uWin ? nextPlayStreak(uWin, now) : { playStreak: 1, bestPlayStreak: 1, today: utcDay(now) };
  const loseSt = uLose ? nextPlayStreak(uLose, now) : { playStreak: 1, bestPlayStreak: 1, today: utcDay(now) };
  const pot = Number(row.pot);
  const ledgerId = row.stake > 0 ? `payout:${matchId}:${winnerId}` : `settle:${matchId}`;

  const stmts = [
    db.prepare(
      `UPDATE matches SET status = 'settled', winner_id = ?, reason = ?, duration_ms = ?,
       p0_mistakes = ?, p1_mistakes = ?, p0_elo_delta = ?, p1_elo_delta = ?, settled_at = ?
       WHERE id = ? AND status = 'escrowed'`
    ).bind(winnerId, reason, Math.max(0, Math.floor(durationMs || 0)), p0Mistakes | 0, p1Mistakes | 0, p0EloDelta, p1EloDelta, now, matchId),
    db.prepare(
      'INSERT INTO coin_ledger (id, user_id, delta, reason, match_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(ledgerId, winnerId, pot, 'payout', matchId, now),
    db.prepare(
      `UPDATE users SET coins = coins + ?, wins = wins + 1, streak = streak + 1,
       best_streak = MAX(best_streak, streak + 1), elo = MAX(100, elo + ?),
       play_streak = ?, best_play_streak = ?, streak_freezes = ?, last_play_day = ?, updated_at = ?
       WHERE id = ?`
    ).bind(pot, winDelta, winSt.playStreak, winSt.bestPlayStreak, winSt.streakFreezes, winSt.today, now, winnerId),
    db.prepare(
      `UPDATE users SET losses = losses + 1, streak = 0, elo = MAX(100, elo + ?),
       play_streak = ?, best_play_streak = ?, streak_freezes = ?, last_play_day = ?, updated_at = ?
       WHERE id = ?`
    ).bind(loseDelta, loseSt.playStreak, loseSt.bestPlayStreak, loseSt.streakFreezes, loseSt.today, now, loserId),
  ];

  try {
    await db.batch(stmts);
    return { ok: true, pot, eloDelta: [p0EloDelta, p1EloDelta] };
  } catch {
    return { ok: true, alreadySettled: true, eloDelta: [0, 0] };
  }
}

export async function refundDuel(db, matchId) {
  const row = await db.prepare('SELECT * FROM matches WHERE id = ?').bind(matchId).first();
  if (!row || row.status !== 'escrowed') return { ok: false };
  const now = Date.now();
  const s = Number(row.stake);
  const stmts = [
    db.prepare("UPDATE matches SET status = 'refunded', reason = 'refund', settled_at = ? WHERE id = ? AND status = 'escrowed'")
      .bind(now, matchId),
  ];
  if (s > 0) {
    stmts.push(
      db.prepare('INSERT INTO coin_ledger (id, user_id, delta, reason, match_id, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(`refund:${matchId}:${row.p0_id}`, row.p0_id, s, 'refund', matchId, now),
      db.prepare('INSERT INTO coin_ledger (id, user_id, delta, reason, match_id, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(`refund:${matchId}:${row.p1_id}`, row.p1_id, s, 'refund', matchId, now),
      db.prepare('UPDATE users SET coins = coins + ?, updated_at = ? WHERE id = ?').bind(s, now, row.p0_id),
      db.prepare('UPDATE users SET coins = coins + ?, updated_at = ? WHERE id = ?').bind(s, now, row.p1_id),
    );
  }
  try {
    await db.batch(stmts);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function getLeaderboard(db, sort = 'coins', limit = 50) {
  const order = sort === 'wins'
    ? 'wins DESC, elo DESC, coins DESC'
    : sort === 'elo'
      ? 'elo DESC, wins DESC, coins DESC'
      : sort === 'streak'
        ? 'best_streak DESC, wins DESC, elo DESC'
        : 'coins DESC, wins DESC, elo DESC';
  const rows = await db.prepare(
    `SELECT id, name, is_guest, coins, wins, losses, streak, best_streak, elo, play_streak
     FROM users
     ORDER BY ${order}
     LIMIT ?`
  ).bind(Math.min(100, Math.max(1, limit | 0))).all();
  return (rows.results || []).map((r, i) => ({
    rank: i + 1,
    id: r.id,
    name: r.name,
    isGuest: !!r.is_guest,
    coins: Number(r.coins),
    wins: Number(r.wins),
    losses: Number(r.losses),
    streak: Number(r.streak),
    bestStreak: Number(r.best_streak),
    elo: Number(r.elo ?? 1000),
    tier: eloTier(r.elo ?? 1000),
    playStreak: Number(r.play_streak || 0),
  }));
}

export async function getMatchHistory(db, userId, limit = 30) {
  const rows = await db.prepare(
    `SELECT * FROM matches
     WHERE status = 'settled' AND (p0_id = ? OR p1_id = ?)
     ORDER BY settled_at DESC
     LIMIT ?`
  ).bind(userId, userId, Math.min(50, Math.max(1, limit | 0))).all();
  return (rows.results || []).map(r => {
    const isP0 = r.p0_id === userId;
    const won = r.winner_id === userId;
    return {
      id: r.id,
      roomCode: r.room_code,
      mode: r.mode,
      diff: r.diff,
      stake: Number(r.stake),
      pot: Number(r.pot),
      won,
      coinDelta: won ? Number(r.stake) : -Number(r.stake),
      eloDelta: isP0 ? Number(r.p0_elo_delta || 0) : Number(r.p1_elo_delta || 0),
      opponentName: isP0 ? r.p1_name : r.p0_name,
      myMistakes: isP0 ? Number(r.p0_mistakes) : Number(r.p1_mistakes),
      oppMistakes: isP0 ? Number(r.p1_mistakes) : Number(r.p0_mistakes),
      reason: r.reason,
      durationMs: Number(r.duration_ms),
      settledAt: Number(r.settled_at),
    };
  });
}

// --- Dormant Google OAuth (PKCE + CSRF state) ---
export function isGoogleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export async function startGoogleAuth(req, env) {
  const url = new URL(req.url);
  if (!isGoogleConfigured(env)) return Response.redirect(`${url.origin}/?auth_error=not_configured`, 302);
  const current = await getSessionUser(req, env);
  const state = randomToken(24);
  const verifier = randomToken(48);
  const challengeBytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const challenge = base64Url(challengeBytes);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM auth_states WHERE created_at < ?').bind(now - AUTH_STATE_TTL_MS),
    env.DB.prepare('INSERT INTO auth_states (state, code_verifier, link_user_id, return_to, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(state, verifier, current?.is_guest ? current.id : null, '/', now),
  ]);
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
  authUrl.searchParams.set('redirect_uri', `${url.origin}/api/auth/google/callback`);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('prompt', 'select_account');
  return Response.redirect(authUrl.toString(), 302);
}

export async function handleGoogleCallback(req, env) {
  const url = new URL(req.url);
  const origin = url.origin;
  const fail = reason => Response.redirect(`${origin}/?auth_error=${encodeURIComponent(reason)}`, 302);
  if (!isGoogleConfigured(env)) return fail('not_configured');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (url.searchParams.get('error') || !code || !state) return fail('cancelled');
  const row = await env.DB.prepare('SELECT * FROM auth_states WHERE state = ?').bind(state).first();
  if (!row || Date.now() - row.created_at > AUTH_STATE_TTL_MS) return fail('expired');
  await env.DB.prepare('DELETE FROM auth_states WHERE state = ?').bind(state).run();

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
      code, code_verifier: row.code_verifier, grant_type: 'authorization_code',
      redirect_uri: `${origin}/api/auth/google/callback`,
    }),
  });
  if (!tokenRes.ok) return fail('token_failed');
  const tok = await tokenRes.json();
  if (!tok.access_token) return fail('token_failed');
  const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tok.access_token}` },
  });
  if (!profileRes.ok) return fail('profile_failed');
  const profile = await profileRes.json();
  const sub = String(profile.sub || '').trim();
  if (!sub) return fail('profile_failed');

  const now = Date.now();
  const googleName = cleanName(profile.given_name || profile.name || 'Player');
  const email = profile.email ? String(profile.email).slice(0, 200) : null;
  const avatar = profile.picture && String(profile.picture).startsWith('https://') ? String(profile.picture).slice(0, 400) : null;
  let targetUser = await env.DB.prepare('SELECT * FROM users WHERE google_sub = ?').bind(sub).first();
  let authStatus = 'signed_in';

  if (targetUser) {
    await env.DB.prepare('UPDATE users SET email = ?, avatar_url = ?, updated_at = ? WHERE id = ?').bind(email, avatar, now, targetUser.id).run();
    if (row.link_user_id && row.link_user_id !== targetUser.id) authStatus = 'switched';
  } else if (row.link_user_id) {
    const up = await env.DB.prepare(
      'UPDATE users SET google_sub = ?, email = ?, avatar_url = ?, is_guest = 0, updated_at = ? WHERE id = ? AND is_guest = 1 AND google_sub IS NULL'
    ).bind(sub, email, avatar, now, row.link_user_id).run();
    if (up.meta.changes === 1) { targetUser = await getUserById(env.DB, row.link_user_id); authStatus = 'upgraded'; }
  }

  if (!targetUser) {
    const id = crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO users (id, name, google_sub, email, avatar_url, is_guest, coins, elo, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, 1000, ?, ?)')
        .bind(id, googleName, sub, email, avatar, STARTING_COINS, now, now),
      env.DB.prepare('INSERT INTO coin_ledger (id, user_id, delta, reason, match_id, created_at) VALUES (?, ?, ?, ?, NULL, ?)')
        .bind(`signup:${id}`, id, STARTING_COINS, 'signup', now),
    ]);
    targetUser = await getUserById(env.DB, id);
  }

  const oldTok = parseCookies(req)[SESSION_COOKIE];
  if (oldTok) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(oldTok)).run();
  const cookie = await issueSession(env.DB, targetUser.id, isHttpsRequest(req));
  return new Response(null, { status: 302, headers: { Location: `${origin}/?auth=${authStatus}`, 'Set-Cookie': cookie, 'Cache-Control': 'no-store' } });
}

export async function logoutSession(req, env) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token && env.DB) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
  return clearSessionCookie(isHttpsRequest(req));
}
