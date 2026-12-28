/* ==========================================================================
   Squircle Design System — Engine-agnostic continuous curvature runtime
   Standalone module: zero app dependencies. Carry into any web app with squircle.css.

   Exports:
     - squirclePath(w, h, r, n)
     - squircleDataUri(w, h, r, stroke, strokeWidth, fill, n, dashed)
     - applySquircle(el)
     - initSquircles(options)
   ========================================================================== */

const SUPPORTS_NATIVE =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('corner-shape', 'squircle');

const TOKEN_MAP = {
  xs: '--sq-xs',
  sm: '--sq-sm',
  md: '--sq-md',
  lg: '--sq-lg',
  xl: '--sq-xl',
  pill: '--sq-pill',
};

/**
 * Generates an SVG path `d` for a rectangle with G2-continuous
 * superellipse (Apple-style squircle) corners.
 * Equation per quadrant: |x/span|^n + |y/span|^n = 1  (n = 4 default).
 */
export function squirclePath(w, h, r, n = 4) {
  w = Math.max(0, w);
  h = Math.max(0, h);
  if (w === 0 || h === 0) return '';

  const minSide = Math.min(w, h);
  const maxR = minSide / 2;
  const clampedR = Math.max(0, Math.min(r, maxR));
  if (clampedR <= 0.1) return `M 0 0 H ${w} V ${h} H 0 Z`;

  const samples = minSide < 24 ? 6 : 10;
  const span = Math.min(maxR, clampedR * 1.28);
  const exp = 2 / Math.max(2.2, n);

  const corner = (cx, cy, sx, sy, startAngle, endAngle) => {
    const pts = [];
    for (let i = 0; i <= samples; i++) {
      const t = startAngle + ((endAngle - startAngle) * i) / samples;
      const cos = Math.cos(t);
      const sin = Math.sin(t);
      pts.push([
        cx + sx * span * Math.sign(cos) * Math.pow(Math.abs(cos), exp),
        cy + sy * span * Math.sign(sin) * Math.pow(Math.abs(sin), exp),
      ]);
    }
    return pts;
  };

  const tr = corner(w - span, span, 1, 1, -Math.PI / 2, 0);
  const br = corner(w - span, h - span, 1, 1, 0, Math.PI / 2);
  const bl = corner(span, h - span, 1, 1, Math.PI / 2, Math.PI);
  const tl = corner(span, span, 1, 1, Math.PI, (3 * Math.PI) / 2);

  const fmt = p => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
  const seg = pts => pts.map(p => `L ${fmt(p)}`).join(' ');

  return [
    `M ${fmt(tl[tl.length - 1])}`,
    `L ${fmt(tr[0])}`,
    seg(tr.slice(1)),
    `L ${fmt(br[0])}`,
    seg(br.slice(1)),
    `L ${fmt(bl[0])}`,
    seg(bl.slice(1)),
    `L ${fmt(tl[0])}`,
    seg(tl.slice(1)),
    'Z',
  ].join(' ');
}

export function squircleDataUri(w, h, r, stroke, strokeWidth, fill = 'none', n = 4, dashed = false) {
  const sw = Math.max(0, strokeWidth || 0);
  const inset = sw / 2;
  const d = squirclePath(Math.max(0, w - sw), Math.max(0, h - sw), Math.max(0, r - inset), n);
  if (!d) return '';
  const dashAttr = dashed ? ` stroke-dasharray="${Math.max(3, sw * 2).toFixed(1)} ${Math.max(2, sw * 1.4).toFixed(1)}"` : '';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<path d="${d}" transform="translate(${inset},${inset})" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashAttr} />` +
    `</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function resolveRadius(el, cs) {
  const attr = el.getAttribute('data-sq');
  if (attr) {
    if (TOKEN_MAP[attr]) {
      const v = parseFloat(cs.getPropertyValue(TOKEN_MAP[attr]));
      if (Number.isFinite(v)) return v;
    } else {
      const v = parseFloat(attr);
      if (Number.isFinite(v)) return v;
    }
  }
  const token = parseFloat(cs.getPropertyValue('--sq-r'));
  if (Number.isFinite(token)) return token;
  const fallback = parseFloat(cs.borderTopLeftRadius);
  return Number.isFinite(fallback) ? fallback : 10;
}

export function applySquircle(el) {
  if (!el || SUPPORTS_NATIVE) return;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;

  const cs = getComputedStyle(el);
  const n = parseFloat(cs.getPropertyValue('--sq-n')) || 4;
  const r = resolveRadius(el, cs);
  const d = squirclePath(rect.width, rect.height, r, n);
  if (!d) return;

  el.style.clipPath = `path('${d}')`;
  el.style.webkitClipPath = `path('${d}')`;

  const bw = parseFloat(cs.borderTopWidth) || 0;
  const bc = cs.borderTopColor;
  const dashed = cs.borderTopStyle === 'dashed';
  const keepBg = el.hasAttribute('data-sq-keep-bg') || el.id === 'board' || el.classList.contains('board-grid');

  if (!keepBg) {
    if (bw > 0 && bc && bc !== 'rgba(0, 0, 0, 0)' && bc !== 'transparent') {
      el.style.backgroundImage = squircleDataUri(rect.width, rect.height, r, bc, bw * 2, 'none', n, dashed);
      el.style.backgroundRepeat = 'no-repeat';
      el.style.backgroundSize = '100% 100%';
    } else if (el.dataset.sqHadStroke === '1') {
      el.style.backgroundImage = '';
    }
    el.dataset.sqHadStroke = bw > 0 ? '1' : '0';
  }
}

export const DEFAULT_SQUIRCLE_SELECTOR = [
  '[data-sq]',
  '.sq-xs', '.sq-sm', '.sq-md', '.sq-lg', '.sq-xl', '.sq-pill',
  'button', 'input', 'select',
  '.card', '.chip', '.chip i', '.board-grid', '#board', '#done', '#s-done',
  '.mode-tabs', '.stakes button', '.queue-box', '.toggle-row',
  '.pot-pill', '.mistake-dots i', '.countdown-ov', '.opp-card', '.mini-board',
  '.opp-tag', '.prog-bar', '.prog-fill', '.duel-lobby', '.vs-box',
  '.modal-card', '.stat-tile', '.bonus-row', '.lb-row', '.result-banner',
  '.toast', '#tb-avatar',
  '.tier', '.delta-pill', '.combo-chip', '.emote-bar button', '.emote-pop',
  '.chart-box', '.daily-card', '.shop-tabs button', '.shop-item', '.shop-swatch', '.mvp-pill',
  '.code-box b', '.vc-btn', '.spectator-banner', '.review-card', '.review-badge',
  '.contrib-bar', '.review-row', '.dot', '.badge-win', '.badge-out',
  '.daily-strip', '.emote-pop-menu', '.mini-pill-btn',
].join(',');

export function initSquircles({
  selector = DEFAULT_SQUIRCLE_SELECTOR,
  observeRoot = document.documentElement,
} = {}) {
  if (typeof document === 'undefined') return { supportedNative: true, refresh: () => {} };

  if (SUPPORTS_NATIVE) {
    document.documentElement.classList.add('sq-native');
    return { supportedNative: true, refresh: () => {} };
  }

  document.documentElement.classList.add('sq-fallback');

  const watched = new Set();
  const ro = new ResizeObserver(entries => {
    for (const entry of entries) applySquircle(entry.target);
  });

  const register = el => {
    if (!(el instanceof HTMLElement) || watched.has(el)) return;
    watched.add(el);
    ro.observe(el);
    applySquircle(el);
  };

  const scan = root => {
    if (!root || !root.querySelectorAll) return;
    if (root instanceof HTMLElement && root.matches(selector)) register(root);
    root.querySelectorAll(selector).forEach(register);
  };

  const refresh = () => {
    for (const el of watched) {
      if (!document.body.contains(el)) { ro.unobserve(el); watched.delete(el); continue; }
      applySquircle(el);
    }
    scan(document.body);
  };

  scan(document.body);

  const mo = new MutationObserver(mutations => {
    for (const m of mutations) {
      if (m.type === 'attributes' && m.target === document.documentElement && m.attributeName === 'data-theme') {
        requestAnimationFrame(refresh);
        continue;
      }
      if (m.type === 'attributes' && m.target instanceof HTMLElement) {
        if (m.target.matches(selector)) register(m.target);
        else if (watched.has(m.target)) applySquircle(m.target);
        continue;
      }
      for (const node of m.addedNodes) {
        if (node instanceof HTMLElement) scan(node);
      }
    }
  });
  mo.observe(observeRoot, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'hidden', 'data-sq', 'data-theme', 'style'],
  });

  return { supportedNative: false, refresh };
}
