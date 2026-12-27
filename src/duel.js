// 1v1 Duel engine hosted inside the Room Durable Object when r.mode === 'duel'.
// Server generates puzzles, keeps solution strictly private, sends blind 9x9 silhouettes,
// enforces 3-mistake limit, locks correct digits, runs 30s reconnect grace timer,
// and performs atomic D1 escrow & settlement.

import { generate, CLUES } from '../public/sudoku.js';
import { escrowDuel, settleDuel, refundDuel, getUserById } from './db.js';
import { EMOTE_IDS, eloTier } from './shop.js';

export const DUEL_COUNTDOWN_MS = 3400;
export const DUEL_GRACE_MS = 30000;
export const DUEL_MAX_MISTAKES = 3;
const DAY = 864e5;

function makePlayer(slot, info) {
  return {
    slot,
    userId: info.userId,
    name: info.name,
    isGuest: !!info.isGuest,
    ready: false,
    values: Array(81).fill(0),
    locked: Array(81).fill(0),
    wrong: [],
    mistakeKeys: [], // cell*10 + digit so re-entering exact same wrong digit on same cell never double-counts
    mistakes: 0,
    offlineAt: 0,
    disconnectDeadline: 0,
    coins: Number.isFinite(info.coins) ? info.coins : null,
    elo: Number(info.elo ?? 1000),
    lastEmoteAt: 0,
  };
}

function resetPlayerBoard(p, puzzle) {
  p.values = puzzle.slice();
  p.locked = puzzle.map(v => (v ? 1 : 0));
  p.wrong = [];
  p.mistakeKeys = [];
  p.mistakes = 0;
  p.ready = false;
  p.offlineAt = 0;
  p.disconnectDeadline = 0;
}

function blindMask(puzzle, values) {
  // 0 = empty, 1 = given clue, 2 = filled by player (strictly neutral: no digit, no right/wrong flag!)
  let s = '';
  let filled = 0;
  let totalEmpty = 0;
  for (let i = 0; i < 81; i++) {
    if (puzzle[i]) { s += '1'; }
    else {
      totalEmpty++;
      if (values[i]) { s += '2'; filled++; }
      else s += '0';
    }
  }
  return { mask: s, filled, totalEmpty };
}

export function createPrivateDuelState(code, diff, stake, hostInfo) {
  const safeDiff = CLUES[diff] ? diff : 'medium';
  const safeStake = Math.max(0, Math.floor(Number(stake) || 0));
  return {
    mode: 'duel',
    kind: 'private',
    code,
    diff: safeDiff,
    stake: safeStake,
    pot: safeStake * 2,
    phase: 'waiting', // waiting | lobby | countdown | playing | done
    matchId: null,
    round: 0,
    puzzle: Array(81).fill(0),
    solution: Array(81).fill(0),
    startAt: 0,
    doneAt: 0,
    winner: -1,
    reason: null,
    h2h: [0, 0],
    eloDelta: [0, 0],
    timeline: [[0, 0, 0]],
    players: [makePlayer(0, hostInfo)],
    rematch: null, // { slot, stake }
    createdAt: Date.now(),
  };
}

export function createQuickDuelState(code, diff, stake, p0Info, p1Info) {
  const safeDiff = CLUES[diff] ? diff : 'medium';
  const safeStake = Math.max(0, Math.floor(Number(stake) || 0));
  return {
    mode: 'duel',
    kind: 'quick',
    code,
    diff: safeDiff,
    stake: safeStake,
    pot: safeStake * 2,
    phase: 'lobby',
    matchId: null,
    round: 0,
    puzzle: Array(81).fill(0),
    solution: Array(81).fill(0),
    startAt: 0,
    doneAt: 0,
    winner: -1,
    reason: null,
    h2h: [0, 0],
    eloDelta: [0, 0],
    timeline: [[0, 0, 0]],
    players: [makePlayer(0, p0Info), makePlayer(1, p1Info)],
    rematch: null,
    createdAt: Date.now(),
  };
}

export async function refreshBalances(env, r) {
  await Promise.all(r.players.map(async p => {
    const u = await getUserById(env.DB, p.userId);
    if (u) {
      p.coins = Number(u.coins);
      p.elo = Number(u.elo ?? 1000);
      p.name = u.name;
      p.isGuest = !!u.is_guest;
    }
  }));
}

function filledCount(puzzle, values) {
  let n = 0;
  for (let i = 0; i < 81; i++) if (!puzzle[i] && values[i]) n++;
  return n;
}

function recordTimeline(r, force = false) {
  if (!r.startAt) return;
  const sec = Math.max(0, Math.round(((r.doneAt || Date.now()) - r.startAt) / 1000));
  const p0 = r.players.find(p => p.slot === 0);
  const p1 = r.players.find(p => p.slot === 1);
  if (!p0 || !p1) return;
  const f0 = filledCount(r.puzzle, p0.values);
  const f1 = filledCount(r.puzzle, p1.values);
  r.timeline = r.timeline || [[0, 0, 0]];
  const last = r.timeline[r.timeline.length - 1];
  if (!force && last && sec - last[0] < 2 && (f0 === last[1] && f1 === last[2])) return;
  if (last && last[0] === sec && !(force && r.timeline.length < 2)) {
    last[1] = f0; last[2] = f1;
  } else {
    r.timeline.push([force && sec === last?.[0] ? sec + 1 : sec, f0, f1]);
    if (r.timeline.length > 64) {
      // Compress evenly keeping endpoints
      const kept = [r.timeline[0]];
      for (let i = 1; i < r.timeline.length - 1; i += 2) kept.push(r.timeline[i]);
      kept.push(r.timeline[r.timeline.length - 1]);
      r.timeline = kept;
    }
  }
}

function computeLeadCrossSec(timeline) {
  let prevLead = 0;
  let lastCross = null;
  for (const [sec, f0, f1] of timeline || []) {
    const lead = f0 > f1 ? 1 : f1 > f0 ? -1 : 0;
    if (lead !== 0) {
      if (prevLead !== 0 && lead !== prevLead) lastCross = sec;
      prevLead = lead;
    }
  }
  return lastCross;
}

export function duelSnap(r, youSlot, socks) {
  const now = Date.now();
  const me = r.players.find(p => p.slot === youSlot);
  const opp = r.players.find(p => p.slot !== youSlot) || null;
  const oppBlind = opp ? blindMask(r.puzzle, opp.values) : null;
  const myBlind = me ? blindMask(r.puzzle, me.values) : null;

  return JSON.stringify({
    t: 'ds',
    mode: 'duel',
    kind: r.kind,
    code: r.code,
    diff: r.diff,
    stake: r.stake,
    pot: r.pot,
    phase: r.phase,
    round: r.round,
    you: youSlot,
    now,
    startAt: r.startAt,
    doneAt: r.doneAt,
    winner: r.winner,
    reason: r.reason,
    h2h: r.h2h,
    eloDelta: r.phase === 'done' ? (r.eloDelta || [0, 0]) : [0, 0],
    timeline: r.phase === 'done' ? (r.timeline || []) : [],
    leadCrossSec: r.phase === 'done' ? computeLeadCrossSec(r.timeline) : null,
    maxMistakes: DUEL_MAX_MISTAKES,
    puzzle: r.puzzle,
    rematch: r.rematch,
    me: me ? {
      slot: me.slot,
      name: me.name,
      isGuest: me.isGuest,
      ready: me.ready,
      on: socks.has(me.userId),
      coins: me.coins,
      elo: Number(me.elo ?? 1000),
      tier: eloTier(me.elo ?? 1000),
      values: me.values,
      locked: me.locked,
      wrong: me.wrong,
      mistakes: me.mistakes,
      filled: myBlind.filled,
      totalEmpty: myBlind.totalEmpty,
    } : null,
    opp: opp ? {
      slot: opp.slot,
      name: opp.name,
      isGuest: opp.isGuest,
      ready: opp.ready,
      on: socks.has(opp.userId),
      coins: opp.coins,
      elo: Number(opp.elo ?? 1000),
      tier: eloTier(opp.elo ?? 1000),
      mistakes: opp.mistakes,
      mask: oppBlind.mask,
      filled: oppBlind.filled,
      totalEmpty: oppBlind.totalEmpty,
      disconnectDeadline: opp.disconnectDeadline || 0,
      left: !!opp.left,
    } : null,
  });
}

export function broadcastDuel(r, socks) {
  for (const p of r.players) {
    const ws = socks.get(p.userId);
    if (ws) {
      try { ws.send(duelSnap(r, p.slot, socks)); } catch {}
    }
  }
}

export function nextDuelAlarm(r) {
  const now = Date.now();
  const times = [];
  if (r.phase === 'countdown' && r.startAt > now) times.push(r.startAt + 50);
  if (r.phase === 'countdown' || r.phase === 'playing') {
    for (const p of r.players) {
      if (p.disconnectDeadline && p.disconnectDeadline > 0) times.push(p.disconnectDeadline);
    }
  }
  if (times.length) return Math.min(...times);
  return now + DAY;
}

export async function startDuelRound(host, stakeOverride = null) {
  const r = host.r;
  if (!r || r.players.length !== 2) return { ok: false, error: 'Need 2 players.' };
  const stake = stakeOverride === null ? r.stake : Math.max(0, Math.floor(Number(stakeOverride)));
  const matchId = crypto.randomUUID();

  const [p0, p1] = r.players;
  const esc = await escrowDuel(host.env.DB, {
    matchId,
    roomCode: r.code,
    mode: r.kind,
    diff: r.diff,
    stake,
    p0: { id: p0.userId, name: p0.name },
    p1: { id: p1.userId, name: p1.name },
  });
  if (!esc.ok) {
    await refreshBalances(host.env, r);
    return esc;
  }

  const { puzzle, solution } = generate(r.diff);
  r.stake = stake;
  r.pot = esc.pot;
  r.matchId = matchId;
  r.round = (r.round || 0) + 1;
  r.puzzle = puzzle;
  r.solution = solution;
  r.winner = -1;
  r.reason = null;
  r.rematch = null;
  r.doneAt = 0;
  r.eloDelta = [0, 0];
  r.timeline = [[0, 0, 0]];
  r.startAt = Date.now() + DUEL_COUNTDOWN_MS;
  r.phase = 'countdown';
  for (const p of r.players) {
    resetPlayerBoard(p, puzzle);
    if (!host.socks.has(p.userId)) {
      p.offlineAt = Date.now();
      p.disconnectDeadline = p.offlineAt + DUEL_GRACE_MS;
    }
  }
  await refreshBalances(host.env, r);
  await host.saveDuel();
  broadcastDuel(r, host.socks);
  return { ok: true };
}

export async function finishDuel(host, winnerSlot, reason) {
  const r = host.r;
  if (!r || (r.phase !== 'countdown' && r.phase !== 'playing')) return;
  const winner = r.players.find(p => p.slot === winnerSlot);
  const loser = r.players.find(p => p.slot !== winnerSlot);
  if (!winner || !loser) return;

  r.phase = 'done';
  r.winner = winnerSlot;
  r.reason = reason;
  r.doneAt = Date.now();
  r.rematch = null;
  r.h2h[winnerSlot] = (r.h2h[winnerSlot] || 0) + 1;
  recordTimeline(r, true);
  for (const p of r.players) p.disconnectDeadline = 0;

  if (r.matchId) {
    const res = await settleDuel(host.env.DB, {
      matchId: r.matchId,
      winnerId: winner.userId,
      loserId: loser.userId,
      reason,
      durationMs: Math.max(0, r.doneAt - r.startAt),
      p0Mistakes: r.players[0]?.mistakes || 0,
      p1Mistakes: r.players[1]?.mistakes || 0,
    });
    if (res?.eloDelta) r.eloDelta = res.eloDelta;
  }
  await refreshBalances(host.env, r);
  await host.saveDuel();
  broadcastDuel(r, host.socks);
}

export async function handleDuelAlarm(host) {
  const r = host.r;
  if (!r || r.mode !== 'duel') return;
  const now = Date.now();

  if (r.phase === 'countdown' && now >= r.startAt) {
    r.phase = 'playing';
  }
  if (r.phase === 'countdown' || r.phase === 'playing') {
    const expired = r.players.find(p => !host.socks.has(p.userId) && p.disconnectDeadline > 0 && now >= p.disconnectDeadline);
    if (expired) {
      const winnerSlot = r.players.find(p => p.slot !== expired.slot)?.slot;
      if (winnerSlot !== undefined) {
        await finishDuel(host, winnerSlot, 'disconnect');
        return;
      }
    }
    await host.saveDuel();
    broadcastDuel(r, host.socks);
    return;
  }

  // Idle cleanup for waiting / lobby / done rooms with no live sockets
  if (!host.socks.size) {
    if (r.phase === 'countdown' || r.phase === 'playing') return;
    host.r = null;
    await host.ctx.storage.deleteAll();
  } else {
    await host.ctx.storage.setAlarm(now + DAY);
  }
}

export async function handleDuelMessage(host, me, m, say) {
  const r = host.r;
  if (!r || !me) return;

  // Promote countdown -> playing once startAt passes
  if (r.phase === 'countdown' && Date.now() >= r.startAt) {
    r.phase = 'playing';
  }

  if (m.t === 'ready' && r.phase === 'lobby') {
    const want = !!m.on;
    if (want) {
      await refreshBalances(host.env, r);
      if (r.stake > 0 && me.coins !== null && me.coins < r.stake) {
        return say({ t: 'e', m: `Not enough coins (${r.stake} needed to accept).` });
      }
    }
    me.ready = want;
    if (r.players.length === 2 && r.players.every(p => p.ready)) {
      const res = await startDuelRound(host);
      if (!res.ok) {
        for (const p of r.players) p.ready = false;
        await host.saveDuel();
        broadcastDuel(r, host.socks);
        return say({ t: 'e', m: res.error || 'Could not start duel.' });
      }
      return;
    }
    recordTimeline(r, false);
    await host.saveDuel();
    return broadcastDuel(r, host.socks);
  }

  if (m.t === 'emote' && EMOTE_IDS.includes(m.id)) {
    const now = Date.now();
    if (now - (me.lastEmoteAt || 0) < 900) return;
    me.lastEmoteAt = now;
    const msg = JSON.stringify({ t: 'em', slot: me.slot, name: me.name, id: m.id });
    for (const p of r.players) {
      const w = host.socks.get(p.userId);
      if (w) try { w.send(msg); } catch {}
    }
    return;
  }

  if (m.t === 'set' && r.phase === 'playing') {
    const c = m.c | 0;
    const v = m.v | 0;
    if (c < 0 || c >= 81 || v < 0 || v > 9) return;
    if (r.puzzle[c] || me.locked[c]) return; // Given & correctly solved cells are locked!

    if (v === 0) {
      me.values[c] = 0;
      me.wrong = me.wrong.filter(i => i !== c);
      await host.saveDuel();
      return broadcastDuel(r, host.socks);
    }

    const correct = r.solution[c];
    me.values[c] = v;
    if (v === correct) {
      me.locked[c] = 1;
      me.wrong = me.wrong.filter(i => i !== c);
      // Check win condition
      const solved = me.values.every((val, i) => val === r.solution[i]);
      if (solved) {
        await finishDuel(host, me.slot, 'solved');
        return;
      }
    } else {
      if (!me.wrong.includes(c)) me.wrong.push(c);
      const key = c * 10 + v;
      if (!me.mistakeKeys.includes(key)) {
        me.mistakeKeys.push(key);
        me.mistakes++;
        if (me.mistakes >= DUEL_MAX_MISTAKES) {
          const opp = r.players.find(p => p.slot !== me.slot);
          if (opp) {
            await finishDuel(host, opp.slot, 'mistakes');
            return;
          }
        }
      }
    }
    recordTimeline(r, false);
    await host.saveDuel();
    return broadcastDuel(r, host.socks);
  }

  if (m.t === 'forfeit' || (m.t === 'leave' && (r.phase === 'playing' || r.phase === 'countdown'))) {
    const opp = r.players.find(p => p.slot !== me.slot);
    if (opp) {
      if (m.t === 'leave') {
        me.left = true;
        host.socks.delete(me.userId);
      }
      await finishDuel(host, opp.slot, 'forfeit');
    }
    return;
  }

  if (m.t === 'rematch' && r.phase === 'done') {
    if (r.players.length !== 2 || r.players.some(p => p.left)) {
      return say({ t: 'e', m: 'Opponent left the room.' });
    }
    const wantDouble = !!m.double;
    const targetStake = wantDouble ? r.stake * 2 : r.stake;
    if (wantDouble && r.stake === 0) return say({ t: 'e', m: 'Cannot double a Free match.' });

    await refreshBalances(host.env, r);
    const short = r.players.find(p => p.coins !== null && p.coins < targetStake);
    if (short) {
      return say({ t: 'e', m: `${short.name} doesn't have enough coins (${targetStake} needed).` });
    }

    if (r.rematch && r.rematch.slot !== me.slot && r.rematch.stake === targetStake) {
      const res = await startDuelRound(host, targetStake);
      if (!res.ok) {
        r.rematch = null;
        await host.saveDuel();
        broadcastDuel(r, host.socks);
        return say({ t: 'e', m: res.error || 'Could not start rematch.' });
      }
      return;
    }

    r.rematch = { slot: me.slot, stake: targetStake, double: wantDouble };
    recordTimeline(r, false);
    await host.saveDuel();
    return broadcastDuel(r, host.socks);
  }

  if (m.t === 'leave') {
    host.socks.delete(me.userId);
    if (r.phase === 'waiting' || r.phase === 'lobby') {
      r.players = r.players.filter(p => p.userId !== me.userId);
      if (!r.players.length) {
        if (r.matchId) await refundDuel(host.env.DB, r.matchId);
        host.r = null;
        await host.ctx.storage.deleteAll();
        return;
      }
      r.phase = 'waiting';
      for (const p of r.players) p.ready = false;
    } else if (r.phase === 'done') {
      me.left = true;
      r.rematch = null;
      if (r.players.every(p => p.left)) {
        host.r = null;
        await host.ctx.storage.deleteAll();
        return;
      }
    }
    recordTimeline(r, false);
    await host.saveDuel();
    return broadcastDuel(r, host.socks);
  }
}
