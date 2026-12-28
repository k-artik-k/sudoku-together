// Global Matchmaker Durable Object: pairs players by (stake, diff), checks balances,
// initializes a Duel Room DO, and reports live waiting counts.

import { DurableObject } from 'cloudflare:workers';
import { CLUES } from '../public/sudoku.js';
import { STAKES, getUserById } from './db.js';

const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const genCode = () => Array.from({ length: 4 }, () => ALPHA[Math.random() * ALPHA.length | 0]).join('');

export class Matchmaker extends DurableObject {
  entries = new Map(); // userId -> { userId, name, isGuest, stake, diff, ws, joinedAt }

  constructor(ctx, env) {
    super(ctx, env);
  }

  bucketKey(stake, diff) { return `${stake}:${diff}`; }

  countBucket(stake, diff) {
    let n = 0;
    for (const e of this.entries.values()) {
      if (e.stake === stake && e.diff === diff) n++;
    }
    return n;
  }

  broadcastBucket(stake, diff) {
    const count = this.countBucket(stake, diff);
    const msg = JSON.stringify({ t: 'q', stake, diff, count });
    for (const e of this.entries.values()) {
      if (e.stake === stake && e.diff === diff) {
        try { e.ws.send(msg); } catch {}
      }
    }
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/counts') {
      const counts = {};
      for (const e of this.entries.values()) {
        const k = this.bucketKey(e.stake, e.diff);
        counts[k] = (counts[k] || 0) + 1;
      }
      return new Response(JSON.stringify({ counts, total: this.entries.size }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (req.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected websocket', { status: 426 });
    }

    const userId = req.headers.get('x-st-user-id');
    const name = req.headers.get('x-st-user-name') || 'Player';
    const isGuest = req.headers.get('x-st-user-guest') === '1';
    const stake = Number(url.searchParams.get('stake'));
    const diff = url.searchParams.get('diff') || 'medium';

    const [client, server] = Object.values(new WebSocketPair());
    server.accept();

    const fail = msg => {
      try { server.send(JSON.stringify({ t: 'e', m: msg })); server.close(1008, msg); } catch {}
      return new Response(null, { status: 101, webSocket: client });
    };

    if (!userId) return fail('Session required.');
    if (!STAKES.includes(stake)) return fail('Invalid stake.');
    if (!CLUES[diff]) return fail('Invalid difficulty.');

    const user = await getUserById(this.env.DB, userId);
    if (!user) return fail('Account not found.');
    if (user.coins < stake) return fail(`Not enough coins (${stake} needed).`);

    // Replace any older queue connection for this user so one user can't match themselves
    const prev = this.entries.get(userId);
    if (prev) {
      this.entries.delete(userId);
      try { prev.ws.close(1000, 'replaced'); } catch {}
      this.broadcastBucket(prev.stake, prev.diff);
    }

    const entry = {
      userId,
      name: user.name || name,
      isGuest: !!user.is_guest || isGuest,
      elo: Number(user.elo ?? 1000),
      stake,
      diff,
      ws: server,
      joinedAt: Date.now(),
    };
    this.entries.set(userId, entry);

    server.addEventListener('message', ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'ping') try { server.send(JSON.stringify({ t: 'p' })); } catch {}
      else if (m.t === 'cancel') {
        if (this.entries.get(userId) === entry) {
          this.entries.delete(userId);
          this.broadcastBucket(stake, diff);
        }
        try { server.close(1000, 'cancelled'); } catch {}
      }
    });

    server.addEventListener('close', () => {
      if (this.entries.get(userId) === entry) {
        this.entries.delete(userId);
        this.broadcastBucket(stake, diff);
      }
    });
    server.addEventListener('error', () => {});

    this.broadcastBucket(stake, diff);
    this.tryMatch(stake, diff).catch(() => {});
    // Re-check after 8.1s so Elo window widens cleanly if queue is quiet
    setTimeout(() => this.tryMatch(stake, diff).catch(() => {}), 8100);
    return new Response(null, { status: 101, webSocket: client });
  }

  async tryMatch(stake, diff) {
    const waiting = [...this.entries.values()]
      .filter(e => e.stake === stake && e.diff === diff)
      .sort((a, b) => a.joinedAt - b.joinedAt);
    if (waiting.length < 2) return;

    // Pair within +-150 Elo first; widen cleanly after either player waits >= 8s
    const now = Date.now();
    let a = null, b = null;
    for (let i = 0; i < waiting.length && !a; i++) {
      for (let j = i + 1; j < waiting.length; j++) {
        const wa = now - waiting[i].joinedAt;
        const wb = now - waiting[j].joinedAt;
        const eloGap = Math.abs((waiting[i].elo ?? 1000) - (waiting[j].elo ?? 1000));
        if (eloGap <= 150 || wa >= 8000 || wb >= 8000) {
          a = waiting[i]; b = waiting[j]; break;
        }
      }
    }
    if (!a || !b) return;
    this.entries.delete(a.userId);
    this.entries.delete(b.userId);

    // Re-check balances right before creating the room
    const [ua, ub] = await Promise.all([
      getUserById(this.env.DB, a.userId),
      getUserById(this.env.DB, b.userId),
    ]);
    if (!ua || ua.coins < stake) {
      try { a.ws.send(JSON.stringify({ t: 'e', m: `Not enough coins (${stake} needed).` })); a.ws.close(); } catch {}
      if (ub && ub.coins >= stake) this.entries.set(b.userId, b);
      this.broadcastBucket(stake, diff);
      return;
    }
    if (!ub || ub.coins < stake) {
      try { b.ws.send(JSON.stringify({ t: 'e', m: `Not enough coins (${stake} needed).` })); b.ws.close(); } catch {}
      this.entries.set(a.userId, a);
      this.broadcastBucket(stake, diff);
      return;
    }

    // Create a unique Duel Room DO (retry up to 6 times on code collision)
    let code = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const candidate = genCode();
      const stub = this.env.ROOM.get(this.env.ROOM.idFromName(candidate));
      const res = await stub.fetch('https://internal/init-duel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: candidate,
          kind: 'quick',
          diff,
          stake,
          p0: { userId: ua.id, name: ua.name, isGuest: !!ua.is_guest, coins: Number(ua.coins), elo: Number(ua.elo ?? 1000) },
          p1: { userId: ub.id, name: ub.name, isGuest: !!ub.is_guest, coins: Number(ub.coins), elo: Number(ub.elo ?? 1000) },
        }),
      });
      if (res.ok) { code = candidate; break; }
      if (res.status !== 409) {
        const err = await res.json().catch(() => ({ error: 'Match failed to start.' }));
        for (const x of [a, b]) {
          try { x.ws.send(JSON.stringify({ t: 'e', m: err.error || 'Match failed.' })); x.ws.close(); } catch {}
        }
        this.broadcastBucket(stake, diff);
        return;
      }
    }

    if (!code) {
      // Put both back in queue if unlucky on code collisions
      this.entries.set(a.userId, a);
      this.entries.set(b.userId, b);
      this.broadcastBucket(stake, diff);
      return;
    }

    const msg = JSON.stringify({ t: 'matched', code, stake, diff });
    for (const x of [a, b]) {
      try { x.ws.send(msg); x.ws.close(1000, 'matched'); } catch {}
    }
    this.broadcastBucket(stake, diff);
  }
}
