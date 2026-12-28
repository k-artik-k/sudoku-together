import { DurableObject } from 'cloudflare:workers';
import { solve, CLUES } from '../public/sudoku.js';
import {
  STAKES,
  cleanName,
  json,
  publicUser,
  getFullPublicUser,
  getSessionUser,
  ensureSessionUser,
  updateUserName,
  recordPlayStreak,
  recordDailyCompletion,
  claimDailyBonus,
  claimRefill,
  buyShopItem,
  equipShopItem,
  getLeaderboard,
  getMatchHistory,
  isGoogleConfigured,
  startGoogleAuth,
  handleGoogleCallback,
  logoutSession,
  getUserById,
} from './db.js';
import { SHOP_ITEMS, EMOTE_IDS } from './shop.js';
import {
  DUEL_GRACE_MS,
  createPrivateDuelState,
  createQuickDuelState,
  refreshBalances,
  duelSnap,
  broadcastDuel,
  nextDuelAlarm,
  startDuelRound,
  handleDuelAlarm,
  handleDuelMessage,
} from './duel.js';

export { Matchmaker } from './matchmaker.js';

const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const genCode = () => Array.from({ length: 4 }, () => ALPHA[Math.random() * ALPHA.length | 0]).join('');

function stripAndAttachUserHeaders(req, user) {
  const h = new Headers(req.headers);
  h.delete('x-st-user-id');
  h.delete('x-st-user-name');
  h.delete('x-st-user-guest');
  if (user) {
    h.set('x-st-user-id', user.id);
    h.set('x-st-user-name', user.name);
    h.set('x-st-user-guest', user.is_guest ? '1' : '0');
  }
  return h;
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    const path = u.pathname;

    // Room WebSocket (Co-op OR 1v1 Duel)
    if (path === '/ws' && req.headers.get('Upgrade') === 'websocket') {
      const code = (u.searchParams.get('room') || '').toUpperCase();
      if (!/^[A-Z]{4}$/.test(code)) return new Response('Invalid room code', { status: 400 });
      const user = await getSessionUser(req, env).catch(() => null);
      const fwd = new Request(req.url, { headers: stripAndAttachUserHeaders(req, user) });
      return env.ROOM.get(env.ROOM.idFromName(code)).fetch(fwd);
    }

    // Quick Match Queue WebSocket
    if (path === '/ws/queue' && req.headers.get('Upgrade') === 'websocket') {
      const ensured = await ensureSessionUser(req, env);
      if (!ensured.ok) return new Response(ensured.error, { status: ensured.status || 400 });
      const fwd = new Request(req.url, { headers: stripAndAttachUserHeaders(req, ensured.user) });
      const mmRes = await env.MATCHMAKER.get(env.MATCHMAKER.idFromName('global')).fetch(fwd);
      if (ensured.setCookie) {
        const h = new Headers(mmRes.headers);
        h.append('Set-Cookie', ensured.setCookie);
        return new Response(mmRes.body, { status: mmRes.status, webSocket: mmRes.webSocket, headers: h });
      }
      return mmRes;
    }

    // --- HTTP API Routes ---
    if (!path.startsWith('/api/')) return new Response('Not found', { status: 404 });

    try {
      if (path === '/api/me' && req.method === 'GET') {
        const ensured = await ensureSessionUser(req, env);
        if (!ensured.ok) return json({ ok: false, error: ensured.error }, ensured.status || 429);
        const headers = ensured.setCookie ? { 'Set-Cookie': ensured.setCookie } : {};
        return json({
          ok: true,
          user: await getFullPublicUser(env.DB, ensured.user),
          googleConfigured: isGoogleConfigured(env),
          stakes: STAKES,
        }, 200, headers);
      }

      if (path === '/api/shop' && req.method === 'GET') {
        const ensured = await ensureSessionUser(req, env);
        if (!ensured.ok) return json({ ok: false, error: ensured.error }, ensured.status || 429);
        const headers = ensured.setCookie ? { 'Set-Cookie': ensured.setCookie } : {};
        return json({ ok: true, items: SHOP_ITEMS, user: await getFullPublicUser(env.DB, ensured.user) }, 200, headers);
      }

      if (path === '/api/shop/buy' && req.method === 'POST') {
        const ensured = await ensureSessionUser(req, env);
        if (!ensured.ok) return json({ ok: false, error: ensured.error }, ensured.status || 429);
        const headers = ensured.setCookie ? { 'Set-Cookie': ensured.setCookie } : {};
        const body = await req.json().catch(() => ({}));
        const res = await buyShopItem(env.DB, ensured.user.id, body.itemId);
        if (!res.ok) return json({ ok: false, error: res.error }, 400, headers);
        return json({ ok: true, user: await getFullPublicUser(env.DB, res.user) }, 200, headers);
      }

      if (path === '/api/shop/equip' && req.method === 'POST') {
        const ensured = await ensureSessionUser(req, env);
        if (!ensured.ok) return json({ ok: false, error: ensured.error }, ensured.status || 429);
        const headers = ensured.setCookie ? { 'Set-Cookie': ensured.setCookie } : {};
        const body = await req.json().catch(() => ({}));
        const res = await equipShopItem(env.DB, ensured.user.id, body.itemId);
        if (!res.ok) return json({ ok: false, error: res.error }, 400, headers);
        return json({ ok: true, user: await getFullPublicUser(env.DB, res.user) }, 200, headers);
      }

      if (path === '/api/daily/complete' && req.method === 'POST') {
        const ensured = await ensureSessionUser(req, env);
        if (!ensured.ok) return json({ ok: false, error: ensured.error }, ensured.status || 429);
        const headers = ensured.setCookie ? { 'Set-Cookie': ensured.setCookie } : {};
        const body = await req.json().catch(() => ({}));
        const updated = await recordDailyCompletion(env.DB, ensured.user.id, body);
        return json({ ok: true, user: await getFullPublicUser(env.DB, updated) }, 200, headers);
      }

      if (path === '/api/streak/complete' && req.method === 'POST') {
        const ensured = await ensureSessionUser(req, env);
        if (!ensured.ok) return json({ ok: false, error: ensured.error }, ensured.status || 429);
        const headers = ensured.setCookie ? { 'Set-Cookie': ensured.setCookie } : {};
        const updated = await recordPlayStreak(env.DB, ensured.user.id);
        return json({ ok: true, user: await getFullPublicUser(env.DB, updated) }, 200, headers);
      }

      if (path === '/api/profile' && req.method === 'POST') {
        const ensured = await ensureSessionUser(req, env);
        if (!ensured.ok) return json({ ok: false, error: ensured.error }, ensured.status || 429);
        const body = await req.json().catch(() => ({}));
        const updated = await updateUserName(env.DB, ensured.user.id, body.name);
        const headers = ensured.setCookie ? { 'Set-Cookie': ensured.setCookie } : {};
        return json({ ok: true, user: await getFullPublicUser(env.DB, updated) }, 200, headers);
      }

      if (path === '/api/bonus/daily' && req.method === 'POST') {
        const ensured = await ensureSessionUser(req, env);
        if (!ensured.ok) return json({ ok: false, error: ensured.error }, ensured.status || 429);
        const res = await claimDailyBonus(env.DB, ensured.user.id);
        const headers = ensured.setCookie ? { 'Set-Cookie': ensured.setCookie } : {};
        if (!res.ok) return json({ ok: false, error: res.error }, 400, headers);
        return json({ ok: true, amount: res.amount, user: await getFullPublicUser(env.DB, res.user) }, 200, headers);
      }

      if (path === '/api/bonus/refill' && req.method === 'POST') {
        const ensured = await ensureSessionUser(req, env);
        if (!ensured.ok) return json({ ok: false, error: ensured.error }, ensured.status || 429);
        const res = await claimRefill(env.DB, ensured.user.id);
        const headers = ensured.setCookie ? { 'Set-Cookie': ensured.setCookie } : {};
        if (!res.ok) return json({ ok: false, error: res.error }, 400, headers);
        return json({ ok: true, amount: res.amount, user: await getFullPublicUser(env.DB, res.user) }, 200, headers);
      }

      if (path === '/api/leaderboard' && req.method === 'GET') {
        const sort = u.searchParams.get('sort') || 'coins';
        const rows = await getLeaderboard(env.DB, sort, 50);
        return json({ ok: true, sort, rows });
      }

      if (path === '/api/history' && req.method === 'GET') {
        const user = await getSessionUser(req, env);
        if (!user) return json({ ok: true, rows: [] });
        const rows = await getMatchHistory(env.DB, user.id, 30);
        return json({ ok: true, rows });
      }

      if (path === '/api/queue/counts' && req.method === 'GET') {
        const res = await env.MATCHMAKER.get(env.MATCHMAKER.idFromName('global')).fetch('https://internal/counts');
        const data = await res.json();
        return json({ ok: true, ...data });
      }

      if (path === '/api/room/info' && req.method === 'GET') {
        const code = (u.searchParams.get('code') || '').toUpperCase();
        if (!/^[A-Z]{4}$/.test(code)) return json({ ok: false, error: 'Enter a 4-letter room code.' }, 400);
        const res = await env.ROOM.get(env.ROOM.idFromName(code)).fetch('https://internal/info');
        const data = await res.json();
        return json({ ok: true, ...data });
      }

      if (path === '/api/duel/create' && req.method === 'POST') {
        const ensured = await ensureSessionUser(req, env);
        if (!ensured.ok) return json({ ok: false, error: ensured.error }, ensured.status || 429);
        const headers = ensured.setCookie ? { 'Set-Cookie': ensured.setCookie } : {};
        const body = await req.json().catch(() => ({}));
        const diff = CLUES[body.diff] ? body.diff : 'medium';
        const stake = Number(body.stake);
        if (!STAKES.includes(stake)) return json({ ok: false, error: 'Invalid stake tier.' }, 400, headers);
        let user = ensured.user;
        if (body.name) {
          user = await updateUserName(env.DB, user.id, cleanName(body.name, user.name));
        }
        if (user.coins < stake) {
          return json({ ok: false, error: `Not enough coins (${stake} needed).` }, 400, headers);
        }

        for (let attempt = 0; attempt < 8; attempt++) {
          const code = genCode();
          const stub = env.ROOM.get(env.ROOM.idFromName(code));
          const res = await stub.fetch('https://internal/init-duel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              code,
              kind: 'private',
              diff,
              stake,
              host: { userId: user.id, name: user.name, isGuest: !!user.is_guest, coins: Number(user.coins) },
            }),
          });
          if (res.ok) return json({ ok: true, code, diff, stake, user: publicUser(user) }, 200, headers);
          if (res.status !== 409) {
            const err = await res.json().catch(() => ({ error: 'Could not create room.' }));
            return json({ ok: false, error: err.error || 'Could not create room.' }, 400, headers);
          }
        }
        return json({ ok: false, error: 'Could not allocate a room code. Try again.' }, 503, headers);
      }

      if (path === '/api/auth/google' && req.method === 'GET') {
        return startGoogleAuth(req, env);
      }

      if (path === '/api/auth/google/callback' && req.method === 'GET') {
        return handleGoogleCallback(req, env);
      }

      if (path === '/api/auth/logout' && req.method === 'POST') {
        const clearCookie = await logoutSession(req, env);
        return json({ ok: true }, 200, { 'Set-Cookie': clearCookie });
      }

      return json({ ok: false, error: 'Not found' }, 404);
    } catch (err) {
      return json({ ok: false, error: err?.message || 'Server error' }, 500);
    }
  },
};

const DAY = 864e5;
const okPuzzle = p => Array.isArray(p) && p.length === 81 && p.every(v => Number.isInteger(v) && v >= 0 && v <= 9);
const clueCount = p => p.reduce((n, v) => n + (v ? 1 : 0), 0);
const solved = p => { if (!okPuzzle(p)) return null; const s = p.slice(); return solve(s, 1, false) === 1 ? s : null; };
const fresh = (diff, puzzle, solution) => ({ puzzle, solution, values: puzzle.slice(), owners: Array(81).fill(-1), diff, gid: crypto.randomUUID(), t0: Date.now(), done: 0, endReason: '', started: 1 });

export class Room extends DurableObject {
  socks = new Map(); // player id (coop pid OR duel userId) -> live websocket
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => { this.r = (await ctx.storage.get('r')) || null; });
  }

  async fetch(req) {
    const u = new URL(req.url);

    // Internal endpoints called strictly by Worker or Matchmaker DO (never exposed publicly)
    if (u.pathname === '/info') {
      const r = this.r;
      if (!r) return json({ exists: false });
      if (r.mode === 'duel') {
        return json({
          exists: true,
          mode: 'duel',
          kind: r.kind,
          diff: r.diff,
          stake: r.stake,
          phase: r.phase,
          full: r.players.length >= 2,
        });
      }
      return json({ exists: true, mode: 'coop', diff: r.diff, full: r.players.length >= r.max });
    }

    if (u.pathname === '/init-duel' && req.method === 'POST') {
      if (this.r) return json({ ok: false, error: 'taken' }, 409);
      const body = await req.json();
      if (body.kind === 'quick') {
        this.r = createQuickDuelState(body.code, body.diff, body.stake, body.p0, body.p1);
        const startRes = await startDuelRound(this);
        if (!startRes.ok) {
          this.r = null;
          await this.ctx.storage.deleteAll();
          return json({ ok: false, error: startRes.error || 'Could not start duel.' }, 400);
        }
        return json({ ok: true, code: body.code });
      }
      this.r = createPrivateDuelState(body.code, body.diff, body.stake, body.host);
      await this.saveDuel();
      return json({ ok: true, code: body.code });
    }

    // Public WebSocket upgrade (/ws?room=XXXX)
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    const code = (u.searchParams.get('room') || '').toUpperCase();
    const userInfo = req.headers.get('x-st-user-id')
      ? {
          userId: req.headers.get('x-st-user-id'),
          name: cleanName(req.headers.get('x-st-user-name'), 'Player'),
          isGuest: req.headers.get('x-st-user-guest') === '1',
        }
      : null;

    if (this.r && this.r.mode === 'duel') {
      this.attachDuel(server, code, userInfo);
    } else {
      this.attach(server, code);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  save() { this.ctx.storage.put('r', this.r); this.ctx.storage.setAlarm(Date.now() + DAY); }
  async saveDuel() {
    await this.ctx.storage.put('r', this.r);
    await this.ctx.storage.setAlarm(nextDuelAlarm(this.r));
  }

  async alarm() {
    if (this.r && this.r.mode === 'duel') return handleDuelAlarm(this);
    // Original Co-op idle cleanup: drop rooms nobody is in for a day
    if (this.socks.size) return this.ctx.storage.setAlarm(Date.now() + DAY);
    this.r = null; await this.ctx.storage.deleteAll();
  }

  // --- Duel WebSocket Handler (completely isolated from Co-op) ---
  attachDuel(ws, code, userInfo) {
    const say = o => { try { ws.send(JSON.stringify(o)); } catch {} };
    let me = null;

    const joinDuel = async () => {
      const r = this.r;
      if (!r || r.mode !== 'duel') { say({ t: 'e', m: 'Room not found', gone: 1 }); try { ws.close(); } catch {} return; }
      if (!userInfo?.userId) { say({ t: 'e', m: 'Please refresh to start a session.', gone: 1 }); try { ws.close(); } catch {} return; }

      const dbUser = await getUserById(this.env.DB, userInfo.userId);
      const name = dbUser ? dbUser.name : userInfo.name;
      const isGuest = dbUser ? !!dbUser.is_guest : userInfo.isGuest;
      const coins = dbUser ? Number(dbUser.coins) : null;

      me = r.players.find(p => p.userId === userInfo.userId) || null;
      if (!me) {
        if (r.players.length >= 2 || r.phase !== 'waiting') {
          say({ t: 'e', m: 'Duel room is full.', gone: 1 });
          try { ws.close(); } catch {}
          return;
        }
        const slot = r.players.some(p => p.slot === 0) ? 1 : 0;
        me = {
          slot,
          userId: userInfo.userId,
          name,
          isGuest,
          ready: false,
          values: Array(81).fill(0),
          locked: Array(81).fill(0),
          wrong: [],
          mistakeKeys: [],
          mistakes: 0,
          offlineAt: 0,
          disconnectDeadline: 0,
          coins,
        };
        r.players.push(me);
        r.phase = 'lobby';
      } else {
        me.name = name;
        me.isGuest = isGuest;
        if (coins !== null) me.coins = coins;
        me.offlineAt = 0;
        me.disconnectDeadline = 0;
        me.left = false;
      }

      const old = this.socks.get(me.userId);
      if (old && old !== ws) try { old.close(); } catch {}
      this.socks.set(me.userId, ws);

      await refreshBalances(this.env, r);
      say({ t: 'dj', code: r.code, slot: me.slot, kind: r.kind });
      await this.saveDuel();
      broadcastDuel(r, this.socks);
    };

    const readyPromise = joinDuel().catch(e => { say({ t: 'e', m: e?.message || 'Join error' }); });

    ws.addEventListener('message', async ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'ping') return say({ t: 'p' });
      await readyPromise;
      if (!this.r || this.r.mode !== 'duel' || !me) return;
      await handleDuelMessage(this, me, m, say);
    });

    ws.addEventListener('close', async () => {
      await readyPromise;
      if (!me || !this.r || this.r.mode !== 'duel') return;
      if (this.socks.get(me.userId) === ws) {
        this.socks.delete(me.userId);
        me.offlineAt = Date.now();
        if (this.r.phase === 'countdown' || this.r.phase === 'playing') {
          me.disconnectDeadline = me.offlineAt + DUEL_GRACE_MS;
        }
        await this.saveDuel();
        broadcastDuel(this.r, this.socks);
      }
    });
    ws.addEventListener('error', () => {});
  }

  // --- Original Co-op Room Handler (unchanged behavior!) ---
  snap(you) {
    const r = this.r;
    const wrong = r.values.map((v, i) => v && !r.puzzle[i] && v !== r.solution[i] ? i : -1).filter(i => i >= 0);
    const badSet = new Set(wrong);
    const counts = {};
    for (let i = 0; i < 81; i++) {
      if (r.values[i] && !r.puzzle[i] && !badSet.has(i) && r.owners[i] >= 0) {
        counts[r.owners[i]] = (counts[r.owners[i]] || 0) + 1;
      }
    }
    const mvp = r.done
      ? r.players.map(p => ({ slot: p.slot, name: p.name, count: counts[p.slot] || 0 })).sort((a, b) => b.count - a.count)
      : [];
    const hostSlot = r.players.length ? Math.min(...r.players.map(p => p.slot)) : 0;
    return JSON.stringify({
      t: 's', you, code: r.code, max: r.max, diff: r.diff, gid: r.gid, puzzle: r.puzzle, values: r.values, owners: r.owners, solution: r.solution,
      wrong, mvp,
      started: r.started !== 0, hostSlot,
      players: r.players.map(p => ({
        id: p.id, slot: p.slot, name: p.name, on: this.socks.has(p.id), sel: p.sel,
        errors: p.errors || 0, inVoice: !!p.inVoice, muted: !!p.muted
      })),
      t0: r.t0, done: r.done, endReason: r.endReason, now: Date.now(),
    });
  }
  bc() { for (const p of this.r.players) { const w = this.socks.get(p.id); if (w) try { w.send(this.snap(p.slot)); } catch {} } }

  attach(ws, code) {
    let me = null;
    const say = o => ws.send(JSON.stringify(o));
    ws.addEventListener('message', ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      let r = this.r;
      if (m.t === 'ping') return say({ t: 'p' });

      if (m.t === 'create') {
        if (r) return say({ t: 'e', m: 'taken', taken: 1 });   // code collision: client retries with a new one
        const diff = CLUES[m.diff] ? m.diff : 'easy';
        if (!okPuzzle(m.puzzle) || clueCount(m.puzzle) !== CLUES[diff]) return say({ t: 'e', m: 'Puzzle does not match selected difficulty' });
        const sol = solved(m.puzzle);
        if (!sol) return say({ t: 'e', m: 'Bad puzzle' });
        r = this.r = { ...fresh(diff, m.puzzle, sol), started: 0, t0: 0, code, max: [2, 3, 4].includes(+m.max) ? +m.max : 4, players: [] };
        m.t = 'join';
      }
      if (m.t === 'join') {
        if (!r) return say({ t: 'e', m: 'Room not found', gone: 1 });
        r.players = r.players.filter(p => this.socks.has(p.id) || Date.now() - (p.seen || 0) < 6e5);   // free seats offline 10+ min
        me = r.players.find(p => p.id === m.pid);
        if (!me) {
          if (r.players.length >= r.max) return say({ t: 'e', m: 'Room is full' });
          const slot = [0, 1, 2, 3].find(s => !r.players.some(p => p.slot === s));
          const name = String(m.name || '').replace(/[<>]/g, '').trim().slice(0, 18) || 'Player ' + (slot + 1);
          me = { id: crypto.randomUUID(), slot, name, sel: -1, errors: 0, inVoice: false, muted: false };
          r.players.push(me);
        }
        const old = this.socks.get(me.id); if (old && old !== ws) try { old.close(); } catch {}
        this.socks.set(me.id, ws);
        say({ t: 'j', pid: me.id, code: r.code, name: me.name });
        this.save(); return this.bc();
      }

      if (!r || !me) return;
      const c = m.c | 0, ok = c >= 0 && c < 81;
      if (m.t === 'emote' && EMOTE_IDS.includes(m.id)) {
        const now = Date.now();
        if (now - (me.lastEmoteAt || 0) < 900) return;
        me.lastEmoteAt = now;
        const msg = JSON.stringify({ t: 'em', slot: me.slot, name: me.name, id: m.id });
        for (const p of r.players) { const w = this.socks.get(p.id); if (w) try { w.send(msg); } catch {} }
        return;
      }
      if (m.t === 'start' && r.started === 0) {
        const hostSlot = r.players.length ? Math.min(...r.players.map(p => p.slot)) : 0;
        if (me.slot !== hostSlot) return;
        r.started = 1;
        r.t0 = Date.now();
        this.save(); return this.bc();
      }
      if (m.t === 'sel') { if (r.started === 0) return; me.sel = ok ? c : -1; return this.bc(); }
      else if (m.t === 'erase' && r.started !== 0 && ok && !r.puzzle[c] && !r.done && r.values[c] && r.values[c] !== r.solution[c]) {
        r.values[c] = 0; r.owners[c] = -1;
      }
      else if (m.t === 'set' && r.started !== 0 && ok && !r.puzzle[c] && !r.done) {
        if ((me.errors || 0) >= 5) return;
        const v = m.v | 0; if (v < 0 || v > 9) return;
        if (v && v !== r.solution[c] && v !== r.values[c]) {
          me.errors = (me.errors || 0) + 1;
          const active = r.players.filter(p => this.socks.has(p.id));
          const toCheck = active.length ? active : r.players;
          if (toCheck.length && toCheck.every(p => (p.errors || 0) >= 5)) {
            r.done = Date.now();
            r.endReason = 'errors';
          }
        }
        r.values[c] = v; r.owners[c] = v ? me.slot : -1;
      } else if (m.t === 'hint' && r.started !== 0 && !r.done) {
        if ((me.errors || 0) >= 5) return;
        const open = r.values.map((v, i) => !r.puzzle[i] && v !== r.solution[i] ? i : -1).filter(i => i >= 0);
        if (!open.length) return;
        const t = open.includes(c) ? c : open[Math.random() * open.length | 0];
        r.values[t] = r.solution[t]; r.owners[t] = me.slot;
      } else if (m.t === 'new') {
        if (!okPuzzle(m.puzzle) || clueCount(m.puzzle) !== CLUES[r.diff]) return say({ t: 'e', m: 'Puzzle does not match room difficulty' });
        const sol = solved(m.puzzle);
        if (!sol) return say({ t: 'e', m: 'Bad puzzle' });
        Object.assign(r, fresh(r.diff, m.puzzle, sol));
        r.players.forEach(p => { p.errors = 0; p.sel = -1; });
      } else if (m.t === 'voice_state') {
        me.inVoice = !!m.inVoice;
        me.muted = !!m.muted;
        this.save();
        return this.bc();
      } else if (m.t === 'signal' && m.to) {
        const target = this.socks.get(m.to);
        if (target && target.readyState === 1) {
          try { target.send(JSON.stringify({ t: 'signal', from: me.id, signal: m.signal })); } catch {}
        }
        return;
      } else if (m.t === 'leave') {
        if (me.inVoice) {
          for (const p of r.players) {
            if (p.id !== me.id) {
              const target = this.socks.get(p.id);
              if (target && target.readyState === 1) {
                try { target.send(JSON.stringify({ t: 'signal', from: me.id, signal: { type: 'hangup' } })); } catch {}
              }
            }
          }
        }
        r.players = r.players.filter(p => p !== me); this.socks.delete(me.id); me = null;
        if (!r.players.length) { this.r = null; this.ctx.storage.deleteAll(); return; }
        this.save(); return this.bc();
      } else return;
      if (!r.done && r.values.every((v, i) => v === r.solution[i])) { r.done = Date.now(); r.endReason = 'solved'; }
      this.save(); this.bc();
    });
    ws.addEventListener('close', () => {
      if (me && this.socks.get(me.id) === ws) {
        if (me.inVoice) {
          me.inVoice = false;
          if (this.r) {
            for (const p of this.r.players) {
              if (p.id !== me.id) {
                const target = this.socks.get(p.id);
                if (target && target.readyState === 1) {
                  try { target.send(JSON.stringify({ t: 'signal', from: me.id, signal: { type: 'hangup' } })); } catch {}
                }
              }
            }
          }
        }
        this.socks.delete(me.id); me.seen = Date.now(); this.save(); this.bc();
      }
    });
    ws.addEventListener('error', () => {});
  }
}
