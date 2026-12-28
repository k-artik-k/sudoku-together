// Sudoku Together add-ons: Top bar, Wallet, Shop, Profile, Leaderboard/Rank/History,
// Daily Puzzle + Share Card, Daily Streak, Elo Tiers, Combo Counter, Digit-First Fast Input,
// Reactions, Lead Delta + Post-Match Progress Chart, 1v1 Duel & Bot, Solo, Audio FX & Squircles.
import { generate, generateDaily } from './sudoku.js';
import { initSquircles } from './squircle.js';
import { sfx, isMuted, toggleMute, triggerVictoryFx } from './fx.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s || '').replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
const fmtTime = ms => {
  ms = Math.max(0, ms / 1000 | 0);
  return (ms / 60 | 0) + ':' + String(ms % 60).padStart(2, '0');
};
const fmtCoins = n => Number(n || 0).toLocaleString();
const utcToday = () => new Date().toISOString().slice(0, 10);
const samePeer = (a, b) => a !== b && (
  a % 9 === b % 9 ||
  (a / 9 | 0) === (b / 9 | 0) ||
  ((a / 27 | 0) === (b / 27 | 0) && (a % 9 / 3 | 0) === (b % 9 / 3 | 0))
);
const REASON_LABEL = { solved: 'Solved', mistakes: '3/3', forfeit: 'Forfeit', disconnect: 'DC' };
const EMOTE_LABEL = { gg: 'GG', nice: 'Nice', close: 'Close!', again: 'Again!' };

window.stSfx = sfx;

// --- Floating Reaction Bubble ---
export function showEmote(container, name, id) {
  if (!container || !EMOTE_LABEL[id]) return;
  sfx.emote();
  const el = document.createElement('div');
  el.className = 'emote-pop';
  el.textContent = name ? `${name}: ${EMOTE_LABEL[id]}` : EMOTE_LABEL[id];
  container.append(el);
  setTimeout(() => el.remove(), 1550);
}
window.stShowEmote = showEmote;

const COIN_ICO = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5a2.5 2.5 0 0 1 5 0c0 1.5-2.5 2-2.5 3.5a2.5 2.5 0 0 0 2.5 1.5"/></svg>';
const FIRE_ICO = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2s5 5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-5 2.5-6.5.5 2 1.5 2.5 2.5 2.5 0-2-.5-4 0-6z"/></svg>';
const SND_ON_ICO = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
const SND_OFF_ICO = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

// --- Sound Toggle ---
function syncSoundButtons() {
  const m = isMuted();
  $$('.snd-btn').forEach(b => { b.innerHTML = m ? SND_OFF_ICO : SND_ON_ICO; });
}

// --- Toasts & Modals ---
export function toast(msg, kind = '') {
  const root = $('#toasts');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.textContent = msg;
  root.append(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .25s'; setTimeout(() => el.remove(), 260); }, 2400);
}

let activeModalClose = null;
function openModal(html, { dismissable = true, onClose = null } = {}) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true">${html}</div>`;
  root.hidden = false;
  activeModalClose = () => {
    root.hidden = true;
    root.innerHTML = '';
    const cb = onClose;
    activeModalClose = null;
    if (cb) cb();
  };
  root.onclick = e => { if (dismissable && e.target === root && activeModalClose) activeModalClose(); };
  root.querySelectorAll('[data-close]').forEach(b => b.onclick = () => activeModalClose && activeModalClose());
  return root.querySelector('.modal-card');
}
function closeModal() { if (activeModalClose) activeModalClose(); }

export function modalAlert(msg, title = '') {
  return new Promise(resolve => {
    openModal(
      `<div class="modal-head"><h2>${esc(title || 'Notice')}</h2><button class="modal-x" data-close aria-label="Close">&times;</button></div>
       <div class="meta-line" style="text-align:left;font-size:14px">${esc(msg)}</div>
       <div class="modal-actions"><button class="pri" data-close>OK</button></div>`,
      { onClose: resolve }
    );
  });
}

export function modalConfirm(msg, { title = '', confirmText = 'OK', cancelText = 'Cancel', danger = false } = {}) {
  return new Promise(resolve => {
    let decided = false;
    const finish = v => { if (decided) return; decided = true; closeModal(); resolve(v); };
    const card = openModal(
      `<div class="modal-head"><h2>${esc(title || msg)}</h2><button class="modal-x" data-m-no aria-label="Close">&times;</button></div>
       ${title ? `<div class="meta-line" style="text-align:left;font-size:14px">${esc(msg)}</div>` : ''}
       <div class="modal-actions">
         <button class="btn-ghost" data-m-no>${esc(cancelText)}</button>
         <button class="${danger ? 'btn-danger' : 'pri'}" data-m-yes>${esc(confirmText)}</button>
       </div>`,
      { dismissable: true, onClose: () => { if (!decided) { decided = true; resolve(false); } } }
    );
    card.querySelectorAll('[data-m-no]').forEach(b => b.onclick = () => finish(false));
    card.querySelector('[data-m-yes]').onclick = () => finish(true);
  });
}

window.stToast = toast;
window.stAlert = modalAlert;
window.stConfirm = modalConfirm;

// --- API & Account State ---
let me = null;
let googleConfigured = false;
let squircleCtl = null;
let meReadyPromise = null;
let duelStakeSel = (() => {
  try {
    const saved = localStorage.getItem('stLastStake');
    if (saved !== null && [0, 100, 200, 500, 1000].includes(Number(saved))) return Number(saved);
  } catch {}
  return 0; // Default to Free for new players (ethical zero-anxiety onboarding)
})();
let duelDiffSel = 'medium';

function eloProgressHtml(elo = 1000) {
  const e = Number(elo) || 1000;
  const bands = [
    { min: 0, max: 950, next: 'Silver' },
    { min: 950, max: 1100, next: 'Gold' },
    { min: 1100, max: 1250, next: 'Master' },
    { min: 1250, max: 1400, next: 'GM' },
  ];
  const b = bands.find(x => e < x.max);
  if (!b) return `<div class="elo-prog"><div class="elo-prog-head"><span>${e}</span><span>GM</span></div><div class="prog-bar"><div class="prog-fill" style="width:100%"></div></div></div>`;
  const pct = Math.max(0, Math.min(100, Math.round(((e - b.min) / (b.max - b.min)) * 100)));
  return `<div class="elo-prog"><div class="elo-prog-head"><span>${e} / ${b.max}</span><span>${b.next}</span></div><div class="prog-bar"><div class="prog-fill" style="width:${pct}%"></div></div></div>`;
}

async function api(path, opts = {}) {
  const init = {
    credentials: 'same-origin',
    headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) },
    ...opts,
  };
  if (opts.body && typeof opts.body !== 'string') init.body = JSON.stringify(opts.body);
  const res = await fetch(path, init);
  const data = await res.json().catch(() => ({ ok: false, error: 'Error' }));
  if (data.user) setMe(data.user);
  return { status: res.status, ...data };
}

function applyCosmetics(user) {
  if (!user) return;
  const html = document.documentElement;
  if (user.skin && user.skin !== 'classic') html.dataset.skin = user.skin;
  else delete html.dataset.skin;
  if (user.ink && user.ink !== 'olive') html.dataset.ink = user.ink;
  else delete html.dataset.ink;
  if (squircleCtl && !squircleCtl.supportedNative) requestAnimationFrame(() => squircleCtl.refresh());
}

function setMe(user) {
  me = user;
  applyCosmetics(user);
  if (user && !$('#name').value.trim()) {
    $('#name').value = user.name;
    localStorage.nm = user.name;
  }
  syncTopBar();
  syncStakeButtons();
  syncDailyCard();
}

async function refreshMe() {
  try {
    const r = await api('/api/me');
    if (r.ok) {
      googleConfigured = !!r.googleConfigured;
      setMe(r.user);
    }
  } catch {}
  return me;
}

function ensureMe() {
  if (me) return Promise.resolve(me);
  if (!meReadyPromise) meReadyPromise = refreshMe().finally(() => { meReadyPromise = null; });
  return meReadyPromise;
}

window.stOnCoopWin = async () => {
  sfx.win();
  triggerVictoryFx(me?.fx || 'glow');
  try { await api('/api/streak/complete', { method: 'POST' }); } catch {}
};

function syncTopBar() {
  const bar = $('#top-bar');
  if (!bar) return;
  if (!me) {
    $('#tb-coins-val').textContent = '—';
    $('#tb-streak').hidden = true;
    $('#tb-name').textContent = 'Guest';
    $('#tb-avatar-slot').innerHTML = '';
    return;
  }
  $('#tb-coins-val').textContent = fmtCoins(me.coins);
  const st = Number(me.playStreak || 0);
  $('#tb-streak').hidden = st <= 0;
  $('#tb-streak-val').textContent = st;
  $('#tb-name').textContent = me.name;
  $('#tb-avatar-slot').innerHTML = me.avatarUrl
    ? `<img id="tb-avatar" src="${esc(me.avatarUrl)}" alt="">`
    : `<span id="tb-avatar" class="ph">${esc((me.name || 'P')[0].toUpperCase())}</span>`;
}

function syncStakeButtons() {
  $$('#duel-stakes button').forEach(b => {
    const s = +b.dataset.v;
    b.classList.toggle('on', s === duelStakeSel);
    b.disabled = !!(me && s > me.coins && s > 0);
  });
  if (me && duelStakeSel > me.coins) {
    duelStakeSel = [1000, 500, 200, 100, 0].find(s => s <= me.coins) ?? 0;
    $$('#duel-stakes button').forEach(b => b.classList.toggle('on', +b.dataset.v === duelStakeSel));
  }
}

function tierBadgeHtml(tier) {
  if (!tier) return '';
  return `<span class="tier ${esc(tier.id)}">${esc(tier.name)}</span>`;
}

// --- View Routing ---
function showOnly(id) {
  const isLobby = id === 'lobby';
  $('#top-bar').hidden = !isLobby;
  $('#lobby').hidden = !isLobby;
  $('#g').hidden = id !== 'g';
  $('#duel').hidden = id !== 'duel';
  $('#solo').hidden = id !== 'solo';
}
window.stShowLobby = () => showOnly('lobby');

function setLobbyTab(tab) {
  $$('#mode-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $$('.pane[data-pane]').forEach(p => p.hidden = p.dataset.pane !== tab);
  if (tab === '1v1') { syncStakeButtons(); fetchQueueCounts(); }
  if (tab === 'solo') { syncSoloLobbyCard(); syncDailyCard(); }
}

// --- Wallet Modal ---
async function openWalletModal() {
  await ensureMe();
  const render = () => {
    if (!me) return;
    const waitMs = me.refillReadyAt ? Math.max(0, me.refillReadyAt - Date.now()) : 0;
    const waitMin = Math.ceil(waitMs / 60000);
    const refillMeta = me.coins >= 100 ? '< 100' : me.canRefill ? 'Ready' : `${waitMin}m`;

    const freezeMeta = me.streakFreezes ? ` · ❄ ${me.streakFreezes}` : '';
    const card = openModal(
      `<div class="modal-head"><h2>Wallet</h2><button class="modal-x" data-close aria-label="Close">&times;</button></div>
       <div class="stat-grid">
         <div class="stat-tile"><b>${COIN_ICO} ${fmtCoins(me.coins)}</b><span>Coins</span></div>
         <div class="stat-tile"><b>${me.elo}</b><span>${tierBadgeHtml(me.tier)}</span></div>
         <div class="stat-tile"><b>${FIRE_ICO} ${me.playStreak || 0}</b><span>Streak${freezeMeta}</span></div>
       </div>
       ${eloProgressHtml(me.elo)}
       <div class="bonus-row">
         <div><b>Daily · +200</b><small>${me.canDaily ? 'Ready' : 'Claimed'}</small></div>
         <button class="pri" id="m-daily" ${me.canDaily ? '' : 'disabled'}>${me.canDaily ? 'Claim' : 'Done'}</button>
       </div>
       <div class="bonus-row">
         <div><b>Refill · +100</b><small>${esc(refillMeta)}</small></div>
         <button class="btn-ghost" id="m-refill" ${me.canRefill ? '' : 'disabled'}>${me.canRefill ? 'Claim' : 'Locked'}</button>
       </div>`
    );

    const db = card.querySelector('#m-daily');
    if (db) db.onclick = async () => {
      db.disabled = true;
      const r = await api('/api/bonus/daily', { method: 'POST' });
      if (r.ok) { sfx.digitComplete(); toast('+200', 'ok'); render(); }
      else toast(r.error || 'Error', 'err');
    };
    const rb = card.querySelector('#m-refill');
    if (rb) rb.onclick = async () => {
      rb.disabled = true;
      const r = await api('/api/bonus/refill', { method: 'POST' });
      if (r.ok) { sfx.digitComplete(); toast('+100', 'ok'); render(); }
      else toast(r.error || 'Error', 'err');
    };
  };
  await refreshMe();
  render();
}

// --- Cosmetic Coin Shop Modal ---
async function openShopModal(initialSlot = 'skin') {
  await ensureMe();
  const r = await api('/api/shop');
  if (!r.ok) return toast('Error', 'err');
  const items = r.items || [];
  let slot = initialSlot;

  const card = openModal(
    `<div class="modal-head"><h2>Shop</h2><span class="pot-pill">${COIN_ICO} <span id="sh-coins">${fmtCoins(me.coins)}</span></span><button class="modal-x" data-close aria-label="Close">&times;</button></div>
     <div class="shop-tabs">
       <button data-s="skin">Skins</button>
       <button data-s="ink">Inks</button>
       <button data-s="fx">FX</button>
     </div>
     <div class="shop-grid" id="sh-grid"></div>`
  );

  const drawShop = () => {
    card.querySelector('#sh-coins').textContent = fmtCoins(me.coins);
    card.querySelectorAll('.shop-tabs button').forEach(b => b.classList.toggle('on', b.dataset.s === slot));
    const list = items.filter(i => i.slot === slot);
    const grid = card.querySelector('#sh-grid');
    grid.innerHTML = list.map(item => {
      const owned = (me.unlocks || []).includes(item.id) || item.price === 0;
      const equipped = me[item.slot] === item.key;
      const bg = item.swatch2 ? `linear-gradient(135deg,${item.swatch} 50%,${item.swatch2} 50%)` : item.swatch;
      const btnText = equipped ? 'Equipped' : owned ? 'Equip' : `${COIN_ICO} ${fmtCoins(item.price)}`;
      const disabled = equipped || (!owned && me.coins < item.price);
      return `<div class="shop-item${equipped ? ' equipped' : ''}">
        <div class="shop-swatch" style="background:${bg}"></div>
        <div class="shop-item-row"><span>${esc(item.name)}</span></div>
        <button class="${equipped ? 'btn-ghost' : owned ? 'btn-ghost' : 'pri'}" data-item="${esc(item.id)}" data-owned="${owned ? '1' : '0'}" ${disabled ? 'disabled' : ''}>${btnText}</button>
      </div>`;
    }).join('');
    grid.querySelectorAll('button[data-item]').forEach(btn => {
      btn.onclick = async () => {
        btn.disabled = true;
        const itemId = btn.dataset.item;
        const owned = btn.dataset.owned === '1';
        const res = await api(owned ? '/api/shop/equip' : '/api/shop/buy', { method: 'POST', body: { itemId } });
        if (res.ok) {
          sfx.digitComplete();
          if (slot === 'fx' && res.user?.fx) triggerVictoryFx(res.user.fx);
          toast(owned ? 'Equipped' : 'Unlocked', 'ok');
          drawShop();
        } else {
          toast(res.error || 'Error', 'err');
          drawShop();
        }
      };
    });
  };
  card.querySelectorAll('.shop-tabs button').forEach(b => b.onclick = () => { slot = b.dataset.s; drawShop(); });
  drawShop();
}

// --- Profile Modal ---
async function openProfileModal() {
  await ensureMe();
  if (!me) return;
  const freezeTxt = me.streakFreezes ? ` · ❄ ${me.streakFreezes}` : '';
  const authHtml = me.isGuest
    ? (googleConfigured
        ? `<button class="google-btn" id="m-google">
             <svg width="16" height="16" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5H1.2v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.2 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.2a12 12 0 0 0 0 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A11.9 11.9 0 0 0 12 0 12 12 0 0 0 1.2 6.6l4 3.1c1-2.9 3.6-4.9 6.8-4.9z"/></svg>
             Continue with Google
           </button>`
        : '')
    : `<div class="bonus-row">
         <div><b>Google</b></div>
         <button class="btn-ghost" id="m-logout">Sign out</button>
       </div>`;
  const card = openModal(
    `<div class="modal-head"><h2>Profile</h2>${tierBadgeHtml(me.tier)}<button class="modal-x" data-close aria-label="Close">&times;</button></div>
     <div style="display:grid;gap:6px">
       <label style="font-size:13px;font-weight:600;color:var(--ink2)">Name</label>
       <div class="row">
         <input id="m-name" maxlength="18" value="${esc(me.name)}">
         <button class="pri" id="m-save-name" style="width:90px">Save</button>
       </div>
     </div>
     <div class="stat-grid">
       <div class="stat-tile"><b>${COIN_ICO} ${fmtCoins(me.coins)}</b><span>Coins</span></div>
       <div class="stat-tile"><b>${me.elo}</b><span>Elo</span></div>
       <div class="stat-tile"><b>${FIRE_ICO} ${me.playStreak || 0}</b><span>Best ${me.bestPlayStreak || 0}${freezeTxt}</span></div>
     </div>
     ${eloProgressHtml(me.elo)}
     ${authHtml}`
  );
  card.querySelector('#m-save-name').onclick = async () => {
    const val = card.querySelector('#m-name').value.trim();
    if (!val) return;
    const r = await api('/api/profile', { method: 'POST', body: { name: val } });
    if (r.ok) { $('#name').value = r.user.name; localStorage.nm = r.user.name; toast('Saved', 'ok'); closeModal(); }
    else toast(r.error || 'Error', 'err');
  };
  const gb = card.querySelector('#m-google');
  if (gb) gb.onclick = () => { location.href = '/api/auth/google'; };
  const lo = card.querySelector('#m-logout');
  if (lo) lo.onclick = async () => {
    await api('/api/auth/logout', { method: 'POST' });
    me = null;
    await refreshMe();
    toast('Signed out');
    closeModal();
  };
}

// --- Leaderboard & Match History Modal ---
async function openLeaderboardModal(initialTab = 'coins') {
  await ensureMe();
  let tab = initialTab;
  const card = openModal(
    `<div class="modal-head"><h2>Leaderboard</h2><button class="modal-x" data-close aria-label="Close">&times;</button></div>
     <div class="lb-tabs" style="grid-template-columns:repeat(5,1fr)">
       <button data-t="coins">Coins</button>
       <button data-t="elo">Rank</button>
       <button data-t="wins">Wins</button>
       <button data-t="streak">Streak</button>
       <button data-t="history">Hist</button>
     </div>
     <div class="lb-list" id="lb-body"><div class="meta-line" style="padding:20px">…</div></div>`
  );
  const body = card.querySelector('#lb-body');
  const load = async t => {
    tab = t;
    card.querySelectorAll('.lb-tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    body.innerHTML = '<div class="meta-line" style="padding:20px">…</div>';
    if (tab === 'history') {
      const r = await api('/api/history');
      if (!r.ok || !r.rows?.length) { body.innerHTML = '<div class="meta-line" style="padding:20px">—</div>'; return; }
      body.innerHTML = r.rows.map(m => {
        const resCls = m.won ? 'lb-hist-win' : 'lb-hist-loss';
        const deltaTxt = m.stake === 0 ? 'Free' : (m.won ? `+${fmtCoins(m.coinDelta)}` : fmtCoins(m.coinDelta));
        const eloTxt = m.eloDelta ? ` · ${m.eloDelta > 0 ? '+' : ''}${m.eloDelta}` : '';
        return `<div class="lb-row">
          <span class="${resCls}" style="width:18px;text-align:center">${m.won ? 'W' : 'L'}</span>
          <div class="lb-name" style="display:grid;gap:1px">
            <span>${esc(m.opponentName)}</span>
            <small style="color:var(--ink2);font-weight:600;font-size:11px">${esc(m.diff)} · ${fmtTime(m.durationMs)} · ${esc(REASON_LABEL[m.reason] || '')}${esc(eloTxt)}</small>
          </div>
          <span class="lb-val ${m.stake ? resCls : ''}">${esc(deltaTxt)}</span>
        </div>`;
      }).join('');
      return;
    }
    const r = await api(`/api/leaderboard?sort=${encodeURIComponent(tab)}`);
    if (!r.ok || !r.rows?.length) { body.innerHTML = '<div class="meta-line" style="padding:20px">—</div>'; return; }
    body.innerHTML = r.rows.map(row => {
      const val = tab === 'coins' ? `${COIN_ICO} ${fmtCoins(row.coins)}`
        : tab === 'elo' ? `${row.elo}`
          : tab === 'wins' ? `${row.wins}`
            : `${row.bestStreak}`;
      const isMe = me && row.id === me.id;
      return `<div class="lb-row${isMe ? ' me' : ''}">
        <span class="lb-rank">${row.rank}</span>
        <div class="lb-name">
          <span>${esc(row.name)}</span>
          ${tierBadgeHtml(row.tier)}
        </div>
        <span class="lb-val">${val}</span>
      </div>`;
    }).join('');
  };
  card.querySelectorAll('.lb-tabs button').forEach(b => b.onclick = () => load(b.dataset.t));
  load(tab);
}

// --- Shared Board Helpers ---
function makeBoardCells(container, onPick) {
  container.innerHTML = '';
  const list = [];
  for (let i = 0; i < 81; i++) {
    const d = document.createElement('div');
    d.dataset.b = 'c' + (i % 9 % 3 === 2 && i % 9 < 8 ? ' r' : '') + ((i / 9 | 0) % 3 === 2 && i < 72 ? ' b' : '');
    d.onpointerdown = e => { e.preventDefault(); onPick(i); };
    container.append(d);
    list.push(d);
  }
  return list;
}

function makePad(container, onDigit) {
  container.innerHTML = '';
  for (let d = 1; d < 10; d++) {
    const b = document.createElement('button');
    b.textContent = d;
    b.dataset.d = d;
    b.onclick = () => onDigit(d);
    container.append(b);
  }
}

function makeMiniBoard(container) {
  container.innerHTML = '';
  const cells = [];
  for (let i = 0; i < 81; i++) {
    const el = document.createElement('i');
    el.className = (i % 9 % 3 === 2 && i % 9 < 8 ? 'mr ' : '') + ((i / 9 | 0) % 3 === 2 && i < 72 ? 'mb' : '');
    container.append(el);
    cells.push(el);
  }
  return cells;
}

function paintMiniBoard(miniCells, mask) {
  for (let i = 0; i < 81; i++) {
    const ch = mask ? mask[i] : '0';
    const base = (i % 9 % 3 === 2 && i % 9 < 8 ? 'mr ' : '') + ((i / 9 | 0) % 3 === 2 && i < 72 ? 'mb ' : '');
    miniCells[i].className = base + (ch === '1' ? 'g' : ch === '2' ? 'f' : '');
  }
}

function renderMistakeDots(el, mistakes, max = 3) {
  let html = '';
  for (let i = 0; i < max; i++) html += `<i class="${i < mistakes ? 'hit' : ''}"></i>`;
  el.innerHTML = html;
}

function clearPeerNotes(notes, i, v) {
  notes[i] = 0;
  for (let j = 0; j < 81; j++) if (samePeer(i, j)) notes[j] &= ~(1 << v);
}

function computeCompletedUnits(values, badSet) {
  const curr = { rows: new Set(), cols: new Set(), boxes: new Set() };
  const okCell = idx => values[idx] && !badSet.has(idx);
  for (let r = 0; r < 9; r++) {
    let ok = true;
    for (let c = 0; c < 9; c++) if (!okCell(r * 9 + c)) { ok = false; break; }
    if (ok) curr.rows.add(r);
  }
  for (let c = 0; c < 9; c++) {
    let ok = true;
    for (let r = 0; r < 9; r++) if (!okCell(r * 9 + c)) { ok = false; break; }
    if (ok) curr.cols.add(c);
  }
  for (let b = 0; b < 9; b++) {
    let ok = true;
    const br = (b / 3 | 0) * 3, bc = (b % 3) * 3;
    for (let dr = 0; dr < 3 && ok; dr++) for (let dc = 0; dc < 3; dc++) if (!okCell((br + dr) * 9 + bc + dc)) { ok = false; break; }
    if (ok) curr.boxes.add(b);
  }
  return curr;
}

function animateUnits(cells, prev, curr) {
  const todo = new Set();
  for (const r of curr.rows) if (!prev.rows.has(r)) for (let c = 0; c < 9; c++) todo.add(r * 9 + c);
  for (const c of curr.cols) if (!prev.cols.has(c)) for (let r = 0; r < 9; r++) todo.add(r * 9 + c);
  for (const b of curr.boxes) if (!prev.boxes.has(b)) {
    const br = (b / 3 | 0) * 3, bc = (b % 3) * 3;
    for (let dr = 0; dr < 3; dr++) for (let dc = 0; dc < 3; dc++) todo.add((br + dr) * 9 + bc + dc);
  }
  if (todo.size) {
    sfx.unitComplete();
    todo.forEach(i => { cells[i].classList.remove('solved-anim'); void cells[i].offsetWidth; cells[i].classList.add('solved-anim'); });
  }
}

function paintBoardCells(cells, padEl, { puzzle, values, locked, wrong, notes, sel, fastMode, armedDigit }) {
  const bad = new Set(wrong || []);
  const sv = fastMode && armedDigit ? armedDigit : (sel >= 0 ? values[sel] : 0);
  const cnt = Array(10).fill(0);
  for (let i = 0; i < 81; i++) {
    const g = puzzle[i];
    const c = [cells[i].dataset.b];
    if (g) c.push('g');
    else if (locked && locked[i] && values[i]) c.push('locked');
    if (i === sel) c.push('sel');
    else if (sel >= 0 && samePeer(sel, i)) c.push('pe');
    if (sv && values[i] === sv && i !== sel) c.push('sm');
    if (bad.has(i)) c.push('bad');
    else if (values[i]) cnt[values[i]]++;
    cells[i].className = c.join(' ');
    cells[i].innerHTML = values[i]
      ? values[i]
      : notes[i]
        ? '<div class="n">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => '<i style="font-style:normal">' + (notes[i] >> k & 1 ? k : '') + '</i>').join('') + '</div>'
        : '';
  }
  padEl.querySelectorAll('button').forEach(b => {
    const d = +b.dataset.d;
    b.classList.toggle('x', cnt[d] >= 9);
    b.classList.toggle('armed', !!(fastMode && armedDigit === d));
  });
  return cnt;
}

// --- Post-Match SVG Progress Chart ---
function buildProgressChartSvg(timeline, youSlot, totalEmpty, leadCrossSec) {
  if (!timeline || timeline.length < 2 || !totalEmpty) return '';
  const maxT = Math.max(1, timeline[timeline.length - 1][0]);
  const W = 320, H = 70, pad = 4;
  const x = t => pad + (t / maxT) * (W - pad * 2);
  const y = f => H - pad - (Math.min(totalEmpty, f) / totalEmpty) * (H - pad * 2);
  const oppSlot = 1 - youSlot;
  const mePts = timeline.map(p => `${x(p[0]).toFixed(1)},${y(p[1 + youSlot]).toFixed(1)}`).join(' ');
  const oppPts = timeline.map(p => `${x(p[0]).toFixed(1)},${y(p[1 + oppSlot]).toFixed(1)}`).join(' ');
  const crossX = leadCrossSec !== null && leadCrossSec !== undefined ? x(leadCrossSec).toFixed(1) : null;
  const crossLabel = leadCrossSec !== null && leadCrossSec !== undefined ? `⇄ ${fmtTime(leadCrossSec * 1000)}` : '';
  return `<div class="chart-box">
    <div class="chart-head">
      <span style="color:var(--ac2)">You</span>
      <span>${esc(crossLabel)}</span>
      <span>Opp</span>
    </div>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="var(--ln)" stroke-width="1"/>
      ${crossX ? `<line x1="${crossX}" y1="${pad}" x2="${crossX}" y2="${H - pad}" stroke="var(--ln2)" stroke-width="1" stroke-dasharray="3 3"/>` : ''}
      <polyline points="${oppPts}" fill="none" stroke="var(--ink2)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".65"/>
      <polyline points="${mePts}" fill="none" stroke="var(--ac)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  </div>`;
}

// --- Queue / Quick Match ---
let qws = null;
async function fetchQueueCounts() {
  try {
    const r = await api('/api/queue/counts');
    const el = $('#q-waiting-hint');
    if (r.ok && r.counts) {
      const n = r.counts[`${duelStakeSel}:${duelDiffSel}`] || 0;
      el.hidden = n <= 0;
      el.textContent = n > 0 ? `${n} waiting` : '';
    }
  } catch {}
}

function cancelQueue() {
  if (qws) {
    try { qws.send(JSON.stringify({ t: 'cancel' })); } catch {}
    qws.onclose = null;
    try { qws.close(); } catch {}
    qws = null;
  }
  $('#queue-panel').hidden = true;
  $('#duel-controls').hidden = false;
}

async function startQuickMatch() {
  await ensureMe();
  if (duelStakeSel > 0 && me && me.coins < duelStakeSel) return toast(`${duelStakeSel} coins`, 'err');
  const nm = $('#name').value.trim();
  if (nm && me && nm !== me.name) await api('/api/profile', { method: 'POST', body: { name: nm } });

  cancelQueue();
  $('#duel-controls').hidden = true;
  $('#queue-panel').hidden = false;
  $('#q-meta').innerHTML = `${duelStakeSel ? `${COIN_ICO} ${duelStakeSel}` : 'Free'} · ${duelDiffSel}`;

  const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
  const w = qws = new WebSocket(`${proto}${location.host}/ws/queue?stake=${duelStakeSel}&diff=${encodeURIComponent(duelDiffSel)}`);
  w.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t === 'q') $('#q-meta').innerHTML = `${m.stake ? `${COIN_ICO} ${m.stake}` : 'Free'} · ${m.diff} · ${m.count}`;
    else if (m.t === 'e') { toast(m.m || 'Error', 'err'); cancelQueue(); }
    else if (m.t === 'matched') {
      w.onclose = null; qws = null;
      $('#queue-panel').hidden = true; $('#duel-controls').hidden = false;
      startDuelWs(m.code);
    }
  };
  w.onclose = () => { if (qws === w) { qws = null; $('#queue-panel').hidden = true; $('#duel-controls').hidden = false; } };
}

// --- 1v1 Duel Engine ---
const dCells = makeBoardCells($('#d-board'), i => duelSelect(i));
const dMini = makeMiniBoard($('#d-opp-mini'));
makePad($('#d-pad'), d => {
  if (dFast) { dArmed = dArmed === d ? 0 : d; sfx.select(); renderDuel(); return; }
  duelDigit(d, false);
});

let dws = null, dCode = null, dState = null, dBot = null, dBotTimer = null;
let dNotes = Array(81).fill(0), dSel = -1, dNoteMode = false, dFast = false, dArmed = 0;
let dUndo = [], dCombo = 0, dPrevDigitsDone = new Set();
let dLastMsg = 0, dSkew = 0, dRoundKey = null, dResultShownKey = null, dLastCdTxt = '';
let dPrevUnits = { rows: new Set(), cols: new Set(), boxes: new Set() };

function duelResetLocal() {
  dNotes.fill(0); dSel = -1; dUndo = []; dCombo = 0; dArmed = 0; dLastCdTxt = '';
  dPrevDigitsDone = new Set();
  dPrevUnits = { rows: new Set(), cols: new Set(), boxes: new Set() };
}

function duelSelect(i) {
  dSel = i;
  if (dFast && dArmed && duelIsPlaying() && !dState.puzzle[i] && !dState.me.locked[i]) {
    duelDigit(dArmed, false);
    return;
  }
  sfx.select();
  renderDuel();
}

function stopBot() { if (dBotTimer) { clearTimeout(dBotTimer); dBotTimer = null; } dBot = null; }
function dropDuelWs() { dCode = null; if (dws) { dws.onclose = null; try { dws.close(); } catch {} dws = null; } }

async function createPrivateDuel() {
  await ensureMe();
  const nm = $('#name').value.trim();
  const r = await api('/api/duel/create', { method: 'POST', body: { diff: duelDiffSel, stake: duelStakeSel, name: nm || undefined } });
  if (!r.ok) return toast(r.error || 'Error', 'err');
  startDuelWs(r.code);
}

async function startDuelWs(code) {
  stopBot(); dropDuelWs(); closeModal();
  await ensureMe();
  code = code.toUpperCase();
  dCode = code; dState = null; dRoundKey = null; dResultShownKey = null;
  duelResetLocal();
  history.replaceState(0, '', '?room=' + code);
  showOnly('duel');
  connDuelWs();
}

function handleDuelDiffFeedback(prev, next) {
  if (!prev?.me || !next?.me) return;
  if (next.me.mistakes > prev.me.mistakes) {
    dCombo = 0;
    sfx.mistake();
  } else {
    let newlyLocked = 0;
    for (let i = 0; i < 81; i++) {
      if (next.me.locked[i] && !prev.me.locked[i] && !next.puzzle[i]) newlyLocked++;
    }
    if (newlyLocked > 0) {
      dCombo += newlyLocked;
      sfx.place(dCombo);
    }
  }
}

function connDuelWs() {
  if (!dCode) return;
  const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
  const w = dws = new WebSocket(`${proto}${location.host}/ws?room=${dCode}`);
  w.onopen = () => { dLastMsg = Date.now(); $('#off').hidden = true; };
  w.onmessage = e => {
    dLastMsg = Date.now();
    const m = JSON.parse(e.data);
    if (m.t === 'p') return;
    if (m.t === 'em') { showEmote($('#d-board-wrap'), m.name, m.id); return; }
    if (m.t === 'e') {
      toast(m.m || 'Error', 'err');
      if (m.gone) { dropDuelWs(); history.replaceState(0, '', '/'); showOnly('lobby'); }
      return;
    }
    if (m.t === 'ds') {
      const prev = dState;
      dSkew = m.now - Date.now();
      const rk = `${m.code}:${m.round}`;
      const isNewRound = dRoundKey !== rk;
      if (isNewRound) {
        dRoundKey = rk; duelResetLocal();
        if (m.phase === 'countdown' || m.phase === 'playing') closeModal();
      } else if (m.me && prev?.me) {
        m.me.values.forEach((v, i) => { if (v && v !== prev.me.values[i]) clearPeerNotes(dNotes, i, v); });
        handleDuelDiffFeedback(prev, m);
      }
      dState = m;
      if (m.me && Number.isFinite(m.me.coins) && me) { me.coins = m.me.coins; syncTopBar(); }
      renderDuel(isNewRound);
      if (m.phase === 'done' && dResultShownKey !== rk) {
        dResultShownKey = rk;
        const won = m.winner === m.you;
        if (won) { sfx.win(); triggerVictoryFx(me?.fx || 'glow'); } else sfx.lose();
        refreshMe();
        openDuelResultModal();
      } else if (m.phase === 'done' && dResultShownKey === rk) {
        updateRematchButtons();
      }
    }
  };
  w.onclose = () => {
    if (w !== dws || !dCode) return;
    $('#off').hidden = false;
    setTimeout(() => { if (w === dws && dCode) connDuelWs(); }, 1500);
  };
}

setInterval(() => {
  if (dws && dws.readyState === 1) Date.now() - dLastMsg > 50000 ? dws.close() : dws.send(JSON.stringify({ t: 'ping' }));
}, 20000);

function duelTx(o) { if (dws && dws.readyState === 1) dws.send(JSON.stringify(o)); }

function duelIsPlaying() {
  if (!dState) return false;
  if (dState.phase === 'playing') return true;
  if (dState.phase === 'countdown' && Date.now() + dSkew >= dState.startAt) return true;
  return false;
}

function duelDigit(d, forceNote) {
  if (!duelIsPlaying() || dSel < 0) return;
  const p = dState.puzzle, locked = dState.me.locked, vals = dState.me.values;
  if (p[dSel] || locked[dSel]) return;
  if (dNoteMode || forceNote) {
    if (!vals[dSel]) {
      dUndo.push({ i: dSel, prevVal: vals[dSel], prevNote: dNotes[dSel], isNote: true });
      dNotes[dSel] ^= 1 << d;
      sfx.note();
      renderDuel();
    }
    return;
  }
  if (vals[dSel] === d) return;
  dUndo.push({ i: dSel, prevVal: vals[dSel], prevNote: dNotes[dSel], isNote: false });
  if (dBot) return botPlayerSet(dSel, d);
  duelTx({ t: 'set', c: dSel, v: d });
}

function duelErase() {
  if (!duelIsPlaying() || dSel < 0) return;
  const p = dState.puzzle, locked = dState.me.locked, vals = dState.me.values;
  if (p[dSel] || locked[dSel]) return;
  if (vals[dSel]) {
    dUndo.push({ i: dSel, prevVal: vals[dSel], prevNote: dNotes[dSel], isNote: false });
    if (dBot) return botPlayerSet(dSel, 0);
    duelTx({ t: 'set', c: dSel, v: 0 });
  } else if (dNotes[dSel]) {
    dUndo.push({ i: dSel, prevVal: 0, prevNote: dNotes[dSel], isNote: true });
    dNotes[dSel] = 0;
    sfx.note();
    renderDuel();
  }
}

function duelUndoStep() {
  if (!duelIsPlaying()) return;
  while (dUndo.length) {
    const u = dUndo.pop();
    if (dState.puzzle[u.i] || dState.me.locked[u.i]) continue;
    if (u.isNote) { dNotes[u.i] = u.prevNote; renderDuel(); return; }
    dNotes[u.i] = u.prevNote;
    if (dBot) return botPlayerSet(u.i, u.prevVal);
    duelTx({ t: 'set', c: u.i, v: u.prevVal });
    return;
  }
}

function renderDuel(silentUnits = false) {
  if (!dState) return;
  const isLobby = dState.phase === 'waiting' || dState.phase === 'lobby';
  $('#duel-lobby-view').hidden = !isLobby;
  $('#duel-play-view').hidden = isLobby;
  $('#duel').classList.toggle('active-duel', !isLobby);

  $('#d-code').textContent = dBot ? 'BOT' : dState.code;
  $('#d-diff').textContent = dState.diff;
  $('#d-pot').innerHTML = dState.stake ? `${COIN_ICO} ${fmtCoins(dState.pot)}` : 'Free';
  $('#d-pot').classList.toggle('live', dState.stake > 0);
  $('#d-h2h').textContent = `${dState.h2h[dState.you] || 0} – ${dState.h2h[1 - dState.you] || 0}`;
  $('#d-leave').textContent = dState.phase === 'done' ? 'Lobby' : 'Forfeit';

  if (isLobby) {
    $('#dl-code').textContent = dState.code;
    $('#dl-stake').innerHTML = dState.stake ? `${COIN_ICO} ${fmtCoins(dState.stake)} · Pot ${fmtCoins(dState.pot)}` : 'Free';
    $('#dl-diff').textContent = dState.diff;
    const meBox = $('#dl-me');
    meBox.className = 'vs-box' + (dState.me.ready ? ' ready' : '');
    meBox.innerHTML = `<b>${esc(dState.me.name)}</b><small>${dState.me.ready ? 'Ready' : '—'}</small>`;
    const oppBox = $('#dl-opp');
    if (dState.opp) {
      oppBox.className = 'vs-box' + (dState.opp.ready ? ' ready' : '');
      oppBox.innerHTML = `<b>${esc(dState.opp.name)}</b><small>${dState.opp.ready ? 'Ready' : dState.opp.on ? '…' : 'Offline'}</small>`;
      $('#dl-ready').disabled = false;
      $('#dl-ready').innerHTML = dState.me.ready ? 'Cancel' : dState.stake ? `Accept ${COIN_ICO} ${fmtCoins(dState.stake)}` : 'Ready';
    } else {
      oppBox.className = 'vs-box';
      oppBox.innerHTML = '<b>—</b><small>Waiting</small>';
      $('#dl-ready').disabled = true;
      $('#dl-ready').textContent = 'Waiting…';
    }
    return;
  }

  const opp = dState.opp;
  if (opp) {
    $('#d-opp-name').textContent = opp.name;
    const tierEl = $('#d-opp-tier');
    if (opp.tier && !dBot) { tierEl.hidden = false; tierEl.className = `tier ${opp.tier.id}`; tierEl.textContent = opp.tier.name; }
    else tierEl.hidden = true;
    $('#d-opp-guest').hidden = true;
    const pct = opp.totalEmpty ? Math.round((opp.filled / opp.totalEmpty) * 100) : 0;
    $('#d-opp-pct').textContent = `${pct}%`;
    $('#d-opp-fill').style.width = `${pct}%`;
    // Live lead delta chip (no pulsing dots)
    const lead = (dState.me.filled || 0) - (opp.filled || 0);
    const lEl = $('#d-lead');
    lEl.textContent = lead > 0 ? `+${lead}` : lead < 0 ? `${lead}` : '=';
    lEl.className = 'delta-pill' + (lead > 0 ? ' up' : lead < 0 ? ' down' : '');
    renderMistakeDots($('#d-opp-dots'), opp.mistakes, dState.maxMistakes);
    paintMiniBoard(dMini, opp.mask);
  }

  const comboEl = $('#d-combo');
  if (dCombo >= 3) { comboEl.hidden = false; comboEl.textContent = `${dCombo}×`; }
  else comboEl.hidden = true;

  renderMistakeDots($('#d-my-dots'), dState.me.mistakes, dState.maxMistakes);
  $('#d-nt').textContent = dNoteMode ? 'Notes ●' : 'Notes';
  $('#d-nt').classList.toggle('on', dNoteMode);
  $('#d-fast').classList.toggle('on', dFast);
  $('#d-pad').classList.toggle('notes-on', dNoteMode);
  $('#d-undo').disabled = dUndo.length === 0;
  $('#d-board').classList.toggle('celebrate', dState.phase === 'done' && dState.winner === dState.you);

  const cnt = paintBoardCells(dCells, $('#d-pad'), {
    puzzle: dState.puzzle, values: dState.me.values, locked: dState.me.locked, wrong: dState.me.wrong,
    notes: dNotes, sel: dSel, fastMode: dFast, armedDigit: dArmed,
  });
  if (!silentUnits) {
    for (let d = 1; d <= 9; d++) {
      if (cnt[d] >= 9 && !dPrevDigitsDone.has(d)) { dPrevDigitsDone.add(d); sfx.digitComplete(); }
    }
  } else {
    dPrevDigitsDone = new Set();
    for (let d = 1; d <= 9; d++) if (cnt[d] >= 9) dPrevDigitsDone.add(d);
  }

  const curr = computeCompletedUnits(dState.me.values, new Set(dState.me.wrong));
  if (!silentUnits) animateUnits(dCells, dPrevUnits, curr);
  dPrevUnits = curr;
  updateDuelClockAndCountdown();
}

function updateDuelClockAndCountdown() {
  if (!dState || dState.phase === 'waiting' || dState.phase === 'lobby') return;
  const now = Date.now() + dSkew;
  const rem = dState.startAt - now;
  const ov = $('#d-cd');
  if (dState.phase === 'countdown' && rem > 0) {
    $('#d-board').classList.add('blurred');
    ov.hidden = false;
    const num = rem > 400 ? Math.ceil((rem - 400) / 1000) : 'GO';
    const txt = String(Math.min(3, num) || num);
    if (dLastCdTxt !== txt) {
      dLastCdTxt = txt;
      sfx.countdown(txt === 'GO');
      $('#d-cd-num').textContent = txt;
      $('#d-cd-num').style.animation = 'none';
      void $('#d-cd-num').offsetWidth;
      $('#d-cd-num').style.animation = '';
    }
    $('#d-tm').textContent = '0:00';
  } else {
    $('#d-board').classList.remove('blurred');
    ov.hidden = true;
    $('#d-tm').textContent = fmtTime(Math.max(0, (dState.doneAt || now) - dState.startAt));
  }

  const opp = dState.opp, badge = $('#d-opp-off'), card = $('#d-opp-card');
  if (opp && !opp.on && dState.phase !== 'done' && opp.disconnectDeadline) {
    badge.textContent = `${Math.max(0, Math.ceil((opp.disconnectDeadline - now) / 1000))}s`;
    badge.hidden = false;
    card.classList.add('offline');
  } else {
    badge.hidden = true;
    card.classList.remove('offline');
  }
}

setInterval(updateDuelClockAndCountdown, 200);

function openDuelResultModal() {
  if (!dState || dState.phase !== 'done') return;
  const won = dState.winner === dState.you;
  const stake = dState.stake;
  const deltaStr = stake === 0 ? 'Free' : (won ? `+${COIN_ICO} ${fmtCoins(stake)}` : `-${COIN_ICO} ${fmtCoins(stake)}`);
  const h2hYou = dState.h2h[dState.you] || 0;
  const h2hOpp = dState.h2h[1 - dState.you] || 0;
  const dur = fmtTime(Math.max(0, (dState.doneAt || Date.now()) - dState.startAt));
  const eloD = !dBot && dState.eloDelta ? dState.eloDelta[dState.you] : 0;
  const eloTxt = !dBot && eloD ? ` · ${eloD > 0 ? '+' : ''}${eloD} Elo` : '';
  const chartHtml = buildProgressChartSvg(dState.timeline, dState.you, dState.me.totalEmpty || dState.opp?.totalEmpty || 45, dState.leadCrossSec);

  openModal(
    `<div class="modal-head"><h2>${won ? 'Victory' : 'Defeat'}</h2>${!dBot && dState.me?.tier ? tierBadgeHtml(dState.me.tier) : ''}<button class="modal-x" id="rm-home-x" aria-label="Close">&times;</button></div>
     <div class="result-banner ${won ? 'win' : 'loss'}">
       <b>${deltaStr}</b>
       <span>${esc(REASON_LABEL[dState.reason] || '')} · ${dur}${esc(eloTxt)}</span>
     </div>
     ${chartHtml}
     ${!dBot && dState.me ? eloProgressHtml(dState.me.elo) : ''}
     <div class="stat-grid">
       <div class="stat-tile"><b>${h2hYou} – ${h2hOpp}</b><span>Score</span></div>
       <div class="stat-tile"><b>${dState.me.mistakes}/3</b><span>You</span></div>
       <div class="stat-tile"><b>${dState.opp ? dState.opp.mistakes : 0}/3</b><span>Opp</span></div>
     </div>
     <div id="rm-status" class="meta-line" hidden></div>
     <div class="modal-actions" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
       <button class="pri" id="rm-same">${stake ? `Rematch (${fmtCoins(stake)})` : 'Rematch'}</button>
       <button class="btn-ghost" id="rm-double">${stake ? `2× (${fmtCoins(stake * 2)})` : '2×'}</button>
     </div>
     ${!dBot && dState.kind === 'quick' ? '<button class="btn-ghost" id="rm-next" style="width:100%">Next Match</button>' : ''}
     <button class="btn-ghost" id="rm-leave" style="width:100%">Lobby</button>`,
    { dismissable: false }
  );

  $('#rm-same').onclick = () => { if (dBot) { closeModal(); return startBotDuel(dState.diff); } duelTx({ t: 'rematch', double: false }); };
  $('#rm-double').onclick = () => { if (dBot || !stake) return; duelTx({ t: 'rematch', double: true }); };
  const nextBtn = $('#rm-next');
  if (nextBtn) nextBtn.onclick = () => {
    const nextStake = dState.stake, nextDiff = dState.diff;
    closeModal(); duelTx({ t: 'leave' }); dropDuelWs(); dState = null; history.replaceState(0, '', '/');
    duelStakeSel = nextStake; duelDiffSel = nextDiff;
    setLobbyTab('1v1'); showOnly('lobby'); startQuickMatch();
  };
  const goHome = () => {
    closeModal();
    if (dBot) { stopBot(); dState = null; showOnly('lobby'); return; }
    duelTx({ t: 'leave' }); dropDuelWs(); dState = null; history.replaceState(0, '', '/'); showOnly('lobby');
  };
  $('#rm-leave').onclick = goHome;
  $('#rm-home-x').onclick = goHome;
  updateRematchButtons();
}

function updateRematchButtons() {
  const sameBtn = $('#rm-same'), dblBtn = $('#rm-double'), st = $('#rm-status');
  if (!sameBtn || !dState) return;
  if (dBot) { dblBtn.disabled = true; st.hidden = true; return; }
  const oppLeft = dState.opp?.left, stake = dState.stake, dblStake = stake * 2;
  sameBtn.disabled = !(!oppLeft && (stake === 0 || ((dState.me.coins ?? 0) >= stake && (dState.opp?.coins ?? 0) >= stake)));
  dblBtn.disabled = !(!oppLeft && stake > 0 && (dState.me.coins ?? 0) >= dblStake && (dState.opp?.coins ?? 0) >= dblStake);
  if (oppLeft) { st.hidden = false; st.textContent = 'Left'; }
  else if (dState.rematch) {
    const byMe = dState.rematch.slot === dState.you;
    const lbl = dState.rematch.stake ? `${COIN_ICO} ${fmtCoins(dState.rematch.stake)}` : 'Free';
    st.hidden = false;
    st.innerHTML = byMe ? `Waiting · ${lbl}` : `Opp: ${lbl}`;
  } else { st.hidden = true; st.textContent = ''; }
}

// --- Local Practice vs Bot ---
function startBotDuel(diff = duelDiffSel) {
  cancelQueue(); stopBot(); dropDuelWs(); closeModal();
  const { puzzle, solution } = generate(diff);
  const startAt = Date.now() + 3400;
  const openIdx = [];
  for (let i = 0; i < 81; i++) if (!puzzle[i]) openIdx.push(i);

  dBot = { solution, order: openIdx.slice().sort(() => Math.random() - 0.5), cursor: 0, values: puzzle.slice(), mistakes: 0, diff };
  const h2hPrev = dState?.bot ? dState.h2h : [0, 0];
  dState = {
    t: 'ds', mode: 'duel', kind: 'bot', bot: true, code: 'BOT', diff, stake: 0, pot: 0,
    phase: 'countdown', round: 1, you: 0, now: Date.now(), startAt, doneAt: 0, winner: -1, reason: null,
    h2h: h2hPrev, eloDelta: [0, 0], timeline: [[0, 0, 0]], leadCrossSec: null, maxMistakes: 3, puzzle,
    me: {
      slot: 0, name: me?.name || 'You', isGuest: false, ready: true, on: true, coins: me?.coins ?? 0,
      values: puzzle.slice(), locked: puzzle.map(v => (v ? 1 : 0)), wrong: [], mistakeKeys: new Set(), mistakes: 0, filled: 0, totalEmpty: openIdx.length,
    },
    opp: {
      slot: 1, name: `Bot · ${diff}`, isGuest: false, ready: true, on: true, coins: 0,
      mistakes: 0, mask: puzzle.map(v => (v ? '1' : '0')).join(''), filled: 0, totalEmpty: openIdx.length,
    },
  };
  dSkew = 0; duelResetLocal(); showOnly('duel'); renderDuel(true);

  const pushBotTl = () => {
    const sec = Math.max(0, Math.round(((dState.doneAt || Date.now()) - dState.startAt) / 1000));
    dState.timeline.push([sec, dState.me.filled, dState.opp.filled]);
  };
  const stepMs = { easy: 4800, medium: 6800, hard: 8800, expert: 11000 }[diff] || 6800;
  const promoteAndTick = () => {
    if (!dBot || !dState || dState.phase === 'done') return;
    dState.phase = 'playing'; renderDuel();
    dBotTimer = setTimeout(() => {
      if (!dBot || !dState || dState.phase !== 'playing') return;
      if (Math.random() < 0.08 && dBot.mistakes < 2) { dBot.mistakes++; dState.opp.mistakes = dBot.mistakes; }
      else if (dBot.cursor < dBot.order.length) {
        const idx = dBot.order[dBot.cursor++];
        dBot.values[idx] = dBot.solution[idx];
        let mask = '', filled = 0;
        for (let i = 0; i < 81; i++) {
          if (dState.puzzle[i]) mask += '1';
          else if (dBot.values[i]) { mask += '2'; filled++; }
          else mask += '0';
        }
        dState.opp.mask = mask; dState.opp.filled = filled;
        pushBotTl();
        if (filled === dState.opp.totalEmpty) { finishBot(1, 'solved'); return; }
      }
      renderDuel(); promoteAndTick();
    }, stepMs * (0.65 + Math.random() * 0.7));
  };
  dBotTimer = setTimeout(promoteAndTick, 3450);
}

function botPlayerSet(c, v) {
  const m = dState.me;
  if (v === 0) { m.values[c] = 0; m.wrong = m.wrong.filter(i => i !== c); m.filled = m.values.filter((val, i) => val && !dState.puzzle[i]).length; renderDuel(); return; }
  clearPeerNotes(dNotes, c, v);
  m.values[c] = v;
  m.filled = m.values.filter((val, i) => val && !dState.puzzle[i]).length;
  if (v === dBot.solution[c]) {
    m.locked[c] = 1; m.wrong = m.wrong.filter(i => i !== c);
    dCombo++; sfx.place(dCombo);
    const sec = Math.max(0, Math.round((Date.now() - dState.startAt) / 1000));
    dState.timeline.push([sec, m.filled, dState.opp.filled]);
    if (m.values.every((val, i) => val === dBot.solution[i])) { finishBot(0, 'solved'); return; }
  } else {
    dCombo = 0; sfx.mistake();
    if (!m.wrong.includes(c)) m.wrong.push(c);
    const key = c * 10 + v;
    if (!m.mistakeKeys.has(key)) { m.mistakeKeys.add(key); m.mistakes++; if (m.mistakes >= 3) { finishBot(1, 'mistakes'); return; } }
  }
  renderDuel();
}

function finishBot(winner, reason) {
  stopBot();
  dState.phase = 'done'; dState.winner = winner; dState.reason = reason; dState.doneAt = Date.now();
  dState.h2h[winner] = (dState.h2h[winner] || 0) + 1;
  let prevLead = 0, lastCross = null;
  for (const [sec, f0, f1] of dState.timeline) {
    const ld = f0 > f1 ? 1 : f1 > f0 ? -1 : 0;
    if (ld !== 0) { if (prevLead !== 0 && ld !== prevLead) lastCross = sec; prevLead = ld; }
  }
  dState.leadCrossSec = lastCross;
  if (winner === 0) { sfx.win(); triggerVictoryFx(me?.fx || 'glow'); } else sfx.lose();
  renderDuel(); openDuelResultModal();
}

// --- Solo & Daily Puzzle Mode ---
const SOLO_KEY = 'soloSave';
const sCells = makeBoardCells($('#s-board'), i => {
  sSel = i;
  if (sFast && sArmed && solo && !solo.done && !solo.failed && !solo.puzzle[i]) { soloDigit(sArmed, false); return; }
  sfx.select();
  renderSolo();
});
makePad($('#s-pad'), d => {
  if (sFast) { sArmed = sArmed === d ? 0 : d; sfx.select(); renderSolo(); return; }
  soloDigit(d, false);
});

let solo = null, sSel = -1, sNoteMode = false, sFast = false, sArmed = 0;
let sUndo = [], sCombo = 0, sPrevDigitsDone = new Set();
let sPrevUnits = { rows: new Set(), cols: new Set(), boxes: new Set() };
let soloDiffSel = 'easy';

function loadSoloSave() { try { return JSON.parse(localStorage.getItem(SOLO_KEY) || 'null'); } catch { return null; } }
function saveSolo() { if (!solo) return; try { localStorage.setItem(SOLO_KEY, JSON.stringify(solo)); } catch {} }

function syncSoloLobbyCard() {
  const saved = loadSoloSave();
  const btn = $('#solo-resume');
  btn.hidden = !saved || !!saved.done || !!saved.daily;
  if (saved && !saved.done && !saved.daily) btn.textContent = `Resume · ${saved.diff} · ${fmtTime(saved.elapsedMs || 0)}`;
}

function getDailyLocalDone(day) {
  try { const x = JSON.parse(localStorage.getItem('stDailyDone') || 'null'); return x && x.day === day ? x : null; } catch { return null; }
}

function syncDailyCard() {
  const d = generateDaily(utcToday());
  $('#daily-title').textContent = `Daily #${d.number}`;
  const done = (me?.daily?.day === d.day ? me.daily : null) || getDailyLocalDone(d.day);
  if (done) {
    $('#daily-meta').textContent = `${d.diff} · ✓ ${fmtTime(done.durationMs)}`;
    $('#daily-play').textContent = 'Replay';
    $('#daily-share').hidden = false;
  } else {
    $('#daily-meta').textContent = d.diff;
    $('#daily-play').textContent = 'Play';
    $('#daily-share').hidden = true;
  }
}

function shareDaily(info) {
  const d = generateDaily(utcToday());
  const mistakes = info?.mistakes ?? 0;
  const dur = fmtTime(info?.durationMs ?? 0);
  const grid = mistakes === 0 ? '🟩🟩🟩\n🟩🟩🟩\n🟩🟩🟩' : mistakes === 1 ? '🟩🟩🟩\n🟩🟨🟩\n🟩🟩🟩' : '🟩🟨🟩\n🟩🟩🟩\n🟩🟥🟩';
  const txt = `Sudoku Together #${d.number} · ${d.diff} · ${dur} · ${mistakes}/3\n${grid}`;
  (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject())
    .then(() => toast('Copied', 'ok'), () => modalAlert(txt, 'Share'));
}

function startDailyPuzzle() {
  const d = generateDaily(utcToday());
  solo = {
    diff: d.diff, puzzle: d.puzzle, solution: d.solution, values: d.puzzle.slice(), notes: Array(81).fill(0),
    hintsLeft: 5, mistakes: 0, mistakeKeys: [], limitMistakes: true, elapsedMs: 0,
    done: false, failed: false, daily: { day: d.day, number: d.number },
  };
  sSel = -1; sUndo = []; sCombo = 0; sArmed = 0; sPrevDigitsDone = new Set();
  sPrevUnits = { rows: new Set(), cols: new Set(), boxes: new Set() };
  showOnly('solo');
  renderSolo(true);
}

function startSolo(diff = soloDiffSel, limitMistakes = $('#solo-limit').checked) {
  const { puzzle, solution } = generate(diff);
  solo = {
    diff, puzzle, solution, values: puzzle.slice(), notes: Array(81).fill(0),
    hintsLeft: 5, mistakes: 0, mistakeKeys: [], limitMistakes: !!limitMistakes,
    elapsedMs: 0, done: false, failed: false, daily: null,
  };
  sSel = -1; sUndo = []; sCombo = 0; sArmed = 0; sPrevDigitsDone = new Set();
  sPrevUnits = { rows: new Set(), cols: new Set(), boxes: new Set() };
  saveSolo(); showOnly('solo'); renderSolo(true);
}

function resumeSolo() {
  const saved = loadSoloSave();
  if (!saved) return startSolo();
  solo = saved; solo.notes = solo.notes || Array(81).fill(0); solo.mistakeKeys = solo.mistakeKeys || [];
  sSel = -1; sUndo = []; sCombo = 0; sArmed = 0; sPrevDigitsDone = new Set();
  sPrevUnits = { rows: new Set(), cols: new Set(), boxes: new Set() };
  showOnly('solo'); renderSolo(true);
}

function soloWrongIndices() {
  if (!solo) return [];
  const out = [];
  for (let i = 0; i < 81; i++) if (solo.values[i] && !solo.puzzle[i] && solo.values[i] !== solo.solution[i]) out.push(i);
  return out;
}

async function onSoloWin() {
  sfx.win();
  triggerVictoryFx(me?.fx || 'glow');
  if (solo.daily) {
    const payload = { day: solo.daily.day, diff: solo.diff, durationMs: solo.elapsedMs, mistakes: solo.mistakes };
    try { localStorage.setItem('stDailyDone', JSON.stringify(payload)); } catch {}
    try { await api('/api/daily/complete', { method: 'POST', body: payload }); } catch {}
  } else {
    try { await api('/api/streak/complete', { method: 'POST' }); } catch {}
  }
}

function soloDigit(d, forceNote) {
  if (!solo || solo.done || solo.failed || sSel < 0 || solo.puzzle[sSel]) return;
  if (sNoteMode || forceNote) {
    if (!solo.values[sSel]) {
      sUndo.push({ i: sSel, val: solo.values[sSel], note: solo.notes[sSel] });
      solo.notes[sSel] ^= 1 << d;
      sfx.note();
      if (!solo.daily) saveSolo();
      renderSolo();
    }
    return;
  }
  if (solo.values[sSel] === d) return;
  sUndo.push({ i: sSel, val: solo.values[sSel], note: solo.notes[sSel] });
  solo.values[sSel] = d;
  clearPeerNotes(solo.notes, sSel, d);
  if (d !== solo.solution[sSel]) {
    sCombo = 0; sfx.mistake();
    const key = sSel * 10 + d;
    if (!solo.mistakeKeys.includes(key)) {
      solo.mistakeKeys.push(key); solo.mistakes++;
      if (solo.limitMistakes && solo.mistakes >= 3) { solo.failed = true; sfx.lose(); toast('3/3', 'err'); }
    }
  } else {
    sCombo++; sfx.place(sCombo);
    if (solo.values.every((v, i) => v === solo.solution[i])) { solo.done = true; onSoloWin(); }
  }
  if (!solo.daily) saveSolo();
  renderSolo();
}

function soloErase() {
  if (!solo || solo.done || solo.failed || sSel < 0 || solo.puzzle[sSel]) return;
  if (!solo.values[sSel] && !solo.notes[sSel]) return;
  sUndo.push({ i: sSel, val: solo.values[sSel], note: solo.notes[sSel] });
  if (solo.values[sSel]) solo.values[sSel] = 0; else solo.notes[sSel] = 0;
  sfx.note();
  if (!solo.daily) saveSolo();
  renderSolo();
}

function soloUndoStep() {
  if (!solo || solo.done || solo.failed || !sUndo.length) return;
  const u = sUndo.pop(); solo.values[u.i] = u.val; solo.notes[u.i] = u.note;
  if (!solo.daily) saveSolo();
  renderSolo();
}

function soloHint() {
  if (!solo || solo.done || solo.failed || solo.hintsLeft <= 0) return;
  const open = [];
  for (let i = 0; i < 81; i++) if (!solo.puzzle[i] && solo.values[i] !== solo.solution[i]) open.push(i);
  if (!open.length) return;
  const target = open.includes(sSel) ? sSel : open[Math.random() * open.length | 0];
  solo.hintsLeft--; solo.values[target] = solo.solution[target];
  clearPeerNotes(solo.notes, target, solo.values[target]);
  sfx.place(1);
  if (solo.values.every((v, i) => v === solo.solution[i])) { solo.done = true; onSoloWin(); }
  if (!solo.daily) saveSolo();
  renderSolo();
}

function renderSolo(silentUnits = false) {
  if (!solo) return;
  $('#solo').classList.add('active-solo');
  $('#s-title').textContent = solo.daily ? `DAILY #${solo.daily.number}` : 'SOLO';
  $('#s-diff').textContent = solo.diff;
  $('#s-tm').textContent = fmtTime(solo.elapsedMs);
  $('#s-nt').textContent = sNoteMode ? 'Notes ●' : 'Notes';
  $('#s-nt').classList.toggle('on', sNoteMode);
  $('#s-fast').classList.toggle('on', sFast);
  $('#s-pad').classList.toggle('notes-on', sNoteMode);
  $('#s-undo').disabled = sUndo.length === 0 || solo.done || solo.failed;
  $('#s-hi .hint-count').textContent = solo.hintsLeft;
  $('#s-hi').classList.toggle('no-hints', solo.hintsLeft <= 0 || solo.done || solo.failed);
  $('#s-mistake-wrap').textContent = solo.limitMistakes ? `${solo.mistakes}/3` : `${solo.mistakes}`;

  const comboEl = $('#s-combo');
  if (sCombo >= 3) { comboEl.hidden = false; comboEl.textContent = `${sCombo}×`; }
  else comboEl.hidden = true;

  const wrong = soloWrongIndices();
  const cnt = paintBoardCells(sCells, $('#s-pad'), {
    puzzle: solo.puzzle, values: solo.values, locked: null, wrong, notes: solo.notes, sel: sSel, fastMode: sFast, armedDigit: sArmed,
  });
  if (!silentUnits) {
    for (let d = 1; d <= 9; d++) if (cnt[d] >= 9 && !sPrevDigitsDone.has(d)) { sPrevDigitsDone.add(d); sfx.digitComplete(); }
  } else {
    sPrevDigitsDone = new Set();
    for (let d = 1; d <= 9; d++) if (cnt[d] >= 9) sPrevDigitsDone.add(d);
  }

  $('#s-board').classList.toggle('celebrate', solo.done);
  const doneEl = $('#s-done');
  if (solo.done) {
    doneEl.hidden = false;
    doneEl.style.background = 'var(--ac)';
    doneEl.innerHTML = solo.daily
      ? `Solved · ${fmtTime(solo.elapsedMs)} <button class="btn-ghost" id="s-share-btn" style="margin-left:8px;padding:4px 10px;font-size:12px">Share</button>`
      : `Solved · ${fmtTime(solo.elapsedMs)}`;
    const sb = $('#s-share-btn');
    if (sb) sb.onclick = () => shareDaily({ durationMs: solo.elapsedMs, mistakes: solo.mistakes });
  } else if (solo.failed) {
    doneEl.hidden = false; doneEl.textContent = '3/3'; doneEl.style.background = 'var(--bad)';
  } else { doneEl.hidden = true; }

  const curr = computeCompletedUnits(solo.values, new Set(wrong));
  if (!silentUnits) animateUnits(sCells, sPrevUnits, curr);
  sPrevUnits = curr;
}

setInterval(() => {
  if (solo && !solo.done && !solo.failed && !$('#solo').hidden) {
    solo.elapsedMs += 1000;
    $('#s-tm').textContent = fmtTime(solo.elapsedMs);
    if (!solo.daily && (solo.elapsedMs / 1000 | 0) % 5 === 0) saveSolo();
  }
}, 1000);

// --- Cross-mode Join Helper ---
window.stJoinByCode = async (rawCode, onCoopJoin) => {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return toast('4-letter code', 'err');
  try {
    const r = await api(`/api/room/info?code=${encodeURIComponent(code)}`);
    if (r.ok && r.exists && r.mode === 'duel') return startDuelWs(code);
  } catch {}
  onCoopJoin(code);
};

// --- Wire Events ---
function wireEvents() {
  $('#tb-coins').onclick = openWalletModal;
  $('#tb-streak').onclick = openWalletModal;
  $('#tb-shop').onclick = () => openShopModal('skin');
  $('#tb-lb').onclick = () => openLeaderboardModal('coins');
  $('#tb-profile').onclick = openProfileModal;
  $$('.snd-btn').forEach(b => b.onclick = () => { toggleMute(); syncSoundButtons(); });

  $$('#mode-tabs button').forEach(b => b.onclick = () => setLobbyTab(b.dataset.tab));
  $$('#duel-stakes button').forEach(b => b.onclick = () => {
    duelStakeSel = +b.dataset.v;
    try { localStorage.setItem('stLastStake', String(duelStakeSel)); } catch {}
    syncStakeButtons(); fetchQueueCounts();
  });
  $$('#duel-diff button').forEach(b => b.onclick = () => { duelDiffSel = b.dataset.v; $$('#duel-diff button').forEach(x => x.classList.toggle('on', x === b)); fetchQueueCounts(); });
  $('#q-start').onclick = startQuickMatch;
  $('#q-cancel').onclick = cancelQueue;
  $('#q-bot').onclick = () => startBotDuel(duelDiffSel);
  $('#duel-create').onclick = createPrivateDuel;
  $('#duel-join').onclick = () => { const c = $('#duel-jc').value.trim().toUpperCase(); window.stJoinByCode(c, code => { $('#jc').value = code; $('#join').click(); }); };

  $('#dl-ready').onclick = () => duelTx({ t: 'ready', on: !dState?.me?.ready });
  $('#dl-code').onclick = () => {
    if (!dState?.code) return;
    (navigator.clipboard ? navigator.clipboard.writeText(dState.code) : Promise.reject())
      .then(() => toast('Copied', 'ok'), () => modalAlert(dState.code, 'Code'));
  };
  $('#dl-inv').onclick = () => {
    const u = `${location.origin}/?room=${dState.code}`;
    (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast('Copied', 'ok'), () => modalAlert(u, 'Invite'));
  };
  $('#dl-leave').onclick = () => { duelTx({ t: 'leave' }); dropDuelWs(); dState = null; history.replaceState(0, '', '/'); showOnly('lobby'); };
  $('#d-undo').onclick = duelUndoStep;
  $('#d-er').onclick = duelErase;
  $('#d-nt').onclick = () => { dNoteMode = !dNoteMode; sfx.select(); renderDuel(); };
  $('#d-fast').onclick = () => { dFast = !dFast; if (!dFast) dArmed = 0; sfx.select(); renderDuel(); };
  $('#d-em-toggle').onclick = e => { e.stopPropagation(); $('#d-emotes').hidden = !$('#d-emotes').hidden; };
  document.addEventListener('click', () => {
    const ce = $('#c-emotes'), de = $('#d-emotes');
    if (ce) ce.hidden = true;
    if (de) de.hidden = true;
  });
  $$('#d-emotes button').forEach(b => b.onclick = () => {
    $('#d-emotes').hidden = true;
    if (dBot) {
      showEmote($('#d-board-wrap'), 'You', b.dataset.em);
      setTimeout(() => dBot && showEmote($('#d-board-wrap'), dState.opp.name, ['gg', 'nice', 'close'][Math.random() * 3 | 0]), 800);
      return;
    }
    duelTx({ t: 'emote', id: b.dataset.em });
  });
  $('#d-leave').onclick = async () => {
    if (dBot) {
      if (!(await modalConfirm('Leave?', { confirmText: 'Leave' }))) return;
      stopBot(); dState = null; showOnly('lobby'); return;
    }
    if (dState && dState.phase === 'done') { duelTx({ t: 'leave' }); dropDuelWs(); dState = null; history.replaceState(0, '', '/'); showOnly('lobby'); return; }
    const label = dState?.stake ? `Forfeit -${fmtCoins(dState.stake)} coins?` : 'Forfeit?';
    if (!(await modalConfirm(label, { confirmText: 'Forfeit', danger: true }))) return;
    duelTx({ t: 'forfeit' });
  };

  $('#daily-play').onclick = startDailyPuzzle;
  $('#daily-share').onclick = () => {
    const d = generateDaily(utcToday());
    const done = (me?.daily?.day === d.day ? me.daily : null) || getDailyLocalDone(d.day);
    if (done) shareDaily(done);
  };
  $$('#solo-diff button').forEach(b => b.onclick = () => { soloDiffSel = b.dataset.v; $$('#solo-diff button').forEach(x => x.classList.toggle('on', x === b)); });
  $('#solo-start').onclick = () => startSolo(soloDiffSel, $('#solo-limit').checked);
  $('#solo-resume').onclick = resumeSolo;
  $('#s-undo').onclick = soloUndoStep;
  $('#s-er').onclick = soloErase;
  $('#s-nt').onclick = () => { sNoteMode = !sNoteMode; sfx.select(); renderSolo(); };
  $('#s-fast').onclick = () => { sFast = !sFast; if (!sFast) sArmed = 0; sfx.select(); renderSolo(); };
  $('#s-hi').onclick = soloHint;
  $('#s-nw').onclick = async () => {
    if (solo && !solo.done && !solo.failed && !(await modalConfirm('New puzzle?', { confirmText: 'Start' }))) return;
    startSolo($('#s-nd').value, solo?.limitMistakes ?? false);
  };
  $('#s-back').onclick = () => { if (!solo?.daily) saveSolo(); syncSoloLobbyCard(); syncDailyCard(); showOnly('lobby'); };

  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (!$('#duel').hidden && !$('#duel-play-view').hidden) { e.preventDefault(); duelUndoStep(); return; }
      if (!$('#solo').hidden) { e.preventDefault(); soloUndoStep(); return; }
      return;
    }
    if (!$('#duel').hidden && !$('#duel-play-view').hidden) {
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      const a = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[e.key];
      if (m) duelDigit(+m[1], e.shiftKey);
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') duelErase();
      else if (e.key === 'n' || e.key === 'N') { dNoteMode = !dNoteMode; sfx.select(); renderDuel(); }
      else if (a) { e.preventDefault(); dSel = Math.min(80, Math.max(0, (dSel < 0 ? 40 : dSel) + a)); sfx.select(); renderDuel(); }
    } else if (!$('#solo').hidden) {
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      const a = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[e.key];
      if (m) soloDigit(+m[1], e.shiftKey);
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') soloErase();
      else if (e.key === 'n' || e.key === 'N') { sNoteMode = !sNoteMode; sfx.select(); renderSolo(); }
      else if (a) { e.preventDefault(); sSel = Math.min(80, Math.max(0, (sSel < 0 ? 40 : sSel) + a)); sfx.select(); renderSolo(); }
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && dCode && (!dws || dws.readyState > 1)) connDuelWs();
  });
}

async function init() {
  squircleCtl = initSquircles();
  syncSoundButtons();
  wireEvents();
  syncSoloLobbyCard();
  syncDailyCard();
  await refreshMe();

  const params = new URLSearchParams(location.search);
  const auth = params.get('auth');
  const authErr = params.get('auth_error');
  if (auth) {
    toast(auth === 'upgraded' ? 'Linked' : auth === 'switched' ? 'Switched' : 'Signed in', 'ok');
    history.replaceState(0, '', '/');
  } else if (authErr) {
    const msgs = { not_configured: 'Unavailable', cancelled: 'Cancelled', expired: 'Expired' };
    toast(msgs[authErr] || 'Sign-in error', 'err');
    history.replaceState(0, '', '/');
  }
  const room = params.get('room');
  if (room && /^[A-Z]{4}$/i.test(room)) {
    const code = room.toUpperCase();
    try {
      const info = await api(`/api/room/info?code=${code}`);
      if (info.ok && info.exists && info.mode === 'duel') startDuelWs(code);
    } catch {}
  }
}

init();
