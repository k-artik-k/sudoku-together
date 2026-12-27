// Standalone Web Audio micro-sound pack, haptics & victory particle burst.
// Zero dependencies, unlocked gracefully on first user gesture, persisted mute state.

const MUTE_KEY = 'stMute';
let ctx = null;
let muted = (() => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } })();

function ensureCtx() {
  if (muted) return null;
  if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, dur = 0.08, type = 'sine', gain = 0.06, slideTo = 0, delay = 0) {
  const c = ensureCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(gain, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export const vibe = pattern => {
  if (muted) return;
  try { navigator.vibrate?.(pattern); } catch {}
};

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
  if (!muted) tone(520, 0.06, 'sine', 0.04);
  return muted;
}

export const sfx = {
  select() {
    tone(290, 0.035, 'triangle', 0.025, 240);
  },
  note() {
    tone(640, 0.04, 'triangle', 0.022, 520);
    vibe(5);
  },
  place(combo = 1) {
    const step = Math.min(10, Math.max(0, combo - 1));
    const base = 360 * Math.pow(1.045, step);
    tone(base, 0.09, 'sine', 0.055, base * 1.03);
    vibe(8);
  },
  digitComplete() {
    tone(523.25, 0.16, 'sine', 0.06, 0, 0);
    tone(783.99, 0.22, 'sine', 0.05, 0, 0.06);
  },
  unitComplete() {
    tone(523.25, 0.14, 'triangle', 0.05, 0, 0);
    tone(659.25, 0.14, 'triangle', 0.05, 0, 0.055);
    tone(783.99, 0.2, 'triangle', 0.055, 0, 0.11);
  },
  mistake() {
    tone(180, 0.16, 'sawtooth', 0.045, 115);
    vibe([18, 35, 18]);
  },
  countdown(go = false) {
    tone(go ? 784 : 440, go ? 0.24 : 0.11, 'triangle', 0.055);
  },
  emote() {
    tone(580, 0.08, 'sine', 0.035, 690);
  },
  win() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.28, 'triangle', 0.06, 0, i * 0.075));
    vibe([15, 30, 30]);
  },
  lose() {
    [330, 293.66, 220].forEach((f, i) => tone(f, 0.22, 'sine', 0.05, 0, i * 0.09));
  },
};

// Lightweight Victory Particle Burst (ink splatter / gold confetti)
export function triggerVictoryFx(fx = 'glow') {
  if (fx === 'glow' || typeof document === 'undefined') return;
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:250';
  cv.width = innerWidth * devicePixelRatio;
  cv.height = innerHeight * devicePixelRatio;
  document.body.append(cv);
  const c = cv.getContext('2d');
  c.scale(devicePixelRatio, devicePixelRatio);

  const colors = fx === 'gold'
    ? ['#d4a017', '#f0c850', '#ffe38a', '#9c6e0a', '#ffffff']
    : ['#6b8c42', '#8fb05a', '#7c6bc4', '#c47a3a', '#3a8cc4'];

  const parts = Array.from({ length: fx === 'gold' ? 90 : 65 }, () => ({
    x: innerWidth * 0.5 + (Math.random() - 0.5) * 160,
    y: innerHeight * 0.42,
    vx: (Math.random() - 0.5) * 11,
    vy: -Math.random() * 10 - 3,
    size: 5 + Math.random() * 6,
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 0.25,
    color: colors[Math.random() * colors.length | 0],
    life: 1,
  }));

  let frame = 0;
  const step = () => {
    frame++;
    c.clearRect(0, 0, innerWidth, innerHeight);
    let alive = 0;
    for (const p of parts) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.28;
      p.vx *= 0.985;
      p.rot += p.vr;
      p.life -= 0.014;
      if (p.life <= 0) continue;
      alive++;
      c.save();
      c.globalAlpha = Math.max(0, p.life);
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.fillStyle = p.color;
      // Draw mini squircle-ish rounded rect piece
      c.beginPath();
      c.roundRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65, 2);
      c.fill();
      c.restore();
    }
    if (alive && frame < 110) requestAnimationFrame(step);
    else cv.remove();
  };
  requestAnimationFrame(step);
}
