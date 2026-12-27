# Design System — Apple-Style Continuous Squircle Standard

A **standalone, zero-dependency** continuous-curvature corner system designed to be copied directly into any web project.

## Portable Files

Copy these two files into any app:
- `public/squircle.css` — CSS radius tokens + native `@supports (corner-shape: squircle)` rules + fallback overrides.
- `public/squircle.js` — Superellipse path math, SVG vector border generator, `ResizeObserver` + `MutationObserver` runtime.

## Quick Drop-In Usage (Any App)

```html
<link rel="stylesheet" href="./squircle.css">
<script type="module">
  import { initSquircles } from './squircle.js';
  initSquircles(); // auto-applies to [data-sq], .sq-*, or custom selector
</script>
```

Apply via classes or attributes:

```html
<div class="sq-lg">Card</div>
<button class="sq-sm">Action</button>
<span class="sq-pill">Badge</span>
<div data-sq="20">Custom 20px squircle</div>
<div class="sq-md" data-sq-keep-bg>Keep existing CSS background-image</div>
```

## Radius Scale Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--sq-xs` | `6px` | Tiny avatars, mini-boards, micro chips |
| `--sq-sm` | `10px` | Buttons, inputs, selects, tabs, leaderboard rows |
| `--sq-md` | `14px` | Boards, opponent cards, banners, toasts, mode bar |
| `--sq-lg` | `18px` | Primary cards, lobby containers |
| `--sq-xl` | `24px` | Modals / dialogs |
| `--sq-pill` | `9999px` | Capsules, pills, progress bars |
| `--sq-n` | `4` | Superellipse exponent (`2` = circle, `4` = Apple squircle) |

## Dual-Engine Rendering Strategy

1. **Native Path (`@supports (corner-shape: squircle)`)**
   - Modern Chromium engines support true CSS `corner-shape: squircle` natively.
   - Zero JS overhead; native `border`, `border-style: dashed`, `box-shadow`, `outline`, and `overflow: hidden` all follow continuous curvature.
   - Radius is multiplied by `1.28` because continuous curvature removes less visual corner area than a circular arc of the same nominal radius.

2. **Cross-Browser Fallback (`html.sq-fallback`)**
   - Removes ordinary `border-radius: 0 !important`.
   - Computes an exact superellipse quadrant path per live element bounding box:
     $$\left|\frac{x}{a}\right|^n + \left|\frac{y}{b}\right|^n = 1 \quad (n = 4)$$
   - At the join angles (`0°`, `90°`, `180°`, `270°`), both the **tangent slope** and **curvature** drop smoothly to zero (`G2` continuity), eliminating the abrupt "knee" seen on circular CSS `border-radius`.
   - Applies `clip-path: path('...')` for true clipping masks and paints a pixel-matched vector SVG stroke (including `stroke-dasharray` for dashed borders!) inside the clipped edge.
   - `MutationObserver` re-syncs stroke colors automatically whenever `data-theme` toggles between light and dark.

## App Typography System

| Role | Font Family | Style |
| --- | --- | --- |
| Logo / Headings / Given clues | `Lora` | Bold serif |
| Entered digits / Normal pad | `Source Sans 3` | Clean semi-bold / bold sans |
| **Pad when Notes ON** | `Architects Daughter` | Italic, smaller, muted, dashed accent border |
| Cell candidate notes | `Architects Daughter` | Regular handwriting |
| Timers / Coins / Scores | `Source Sans 3` | `font-variant-numeric: tabular-nums` |

## App Color Tokens

| Token | Light | Dark |
| --- | --- | --- |
| `--paper` | `#f5efe0` | `#1f1b15` |
| `--paper2` | `#ede5d0` | `#2a251c` |
| `--ink` | `#3a3225` | `#ece3d0` |
| `--ink2` | `#6b5e4a` | `#a89c84` |
| `--ln` / `--ln2` | `#c9b998` / `#8a7a5a` | `#4a4233` / `#9c8c6a` |
| `--ac` / `--ac2` | `#6b8c42` / `#557030` | `#8fb05a` / `#a8c874` |
| `--bad` | `#c44` | `#ef7a7a` |
