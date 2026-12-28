# Dependencies & External Services

This app has **zero runtime npm dependencies**. Only `wrangler` is listed as a dev tool.

## `package.json`

| Package | Version | Type | Purpose |
| --- | --- | --- | --- |
| `wrangler` | `^4.0.0` | devDependency | Local dev server, D1 migrations, and Cloudflare deployment |

## Cloudflare Bindings (`wrangler.jsonc`)

| Binding | Type | Purpose |
| --- | --- | --- |
| `assets` (`./public`) | Static Assets | Serves HTML, CSS, JS, and SVG files |
| `ROOM` (`Room`) | Durable Object (SQLite) | One live state instance per 4-letter room code |
| `MATCHMAKER` (`Matchmaker`) | Durable Object (SQLite) | Global Quick Match queue |
| `DB` (`sudoku-together`) | D1 Database (SQLite) | Users, sessions, coins, matches, shop, streaks, daily solves |

## Browser APIs Used

- `WebSocket` — live game and queue sync
- `WebRTC` (`RTCPeerConnection`, `getUserMedia`) — Co-op peer-to-peer voice chat
- `Web Audio API` — sound effects and voice speaking meter
- `ResizeObserver` & `MutationObserver` — fallback squircle path rendering
- `Navigator.vibrate` — optional mobile haptics
- `Navigator.clipboard` — copy room codes, invite links, and daily share cards
- `localStorage` — theme, name, Co-op session, Solo save, Daily cache, mute flag, last stake
- `Canvas 2D` — victory confetti burst

## External Services Loaded by Browser

- **Google Fonts:** `Architects Daughter`, `Lora`, `Source Sans 3` (`fonts.googleapis.com` / `fonts.gstatic.com`)
- **Google STUN servers:** `stun:stun.l.google.com:19302` and `stun:stun1.l.google.com:19302` (for WebRTC peer discovery in Co-op voice chat)
- **Optional dormant service:** Google OAuth 2.0 endpoints (`accounts.google.com`, `oauth2.googleapis.com`, `openidconnect.googleapis.com`) — only used if Google Sign-In secrets are configured and the UI button is turned back on.
