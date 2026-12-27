<p align="center">
  <img src="assets/social-preview.png" alt="Sudoku Together" width="760">
</p>

# Sudoku Together

Real-time multiplayer Sudoku for friends. Create a room, share the code, and solve one puzzle together, live — plus optional 1v1 coin duels, Solo mode, Guest accounts with optional Google Sign-In, and a Leaderboard.

## Features

- **Co-op (original mode)**: Rooms for 2 to 4 players on one shared board with every player's digits in their own color, 4-letter code / invite link, pencil notes, hints, and Undo (`Ctrl+Z`).
- **1v1 Duel (add-on)**:
  - Two separate boards with **blind 9×9 silhouette progress** (neutral filled/empty/given cells only — no opponent digits or error locations), live `%` bar, mistake dots, and timer.
  - **Quick Match** queue (by stake & difficulty) + **Practice vs Bot (Free)**, and **Private 1v1** rooms using `?room=XXXX` codes.
  - Fixed stakes: **Free, 100, 200, 500, 1000** coins (winner takes the full pot, zero fee).
  - Server-generated puzzles, 3-2-1 start countdown, 3-mistake limit, locked correct digits, no hints, 30s reconnect grace timer, and Rematch (same or double stake) with head-to-head score.
- **Guest + optional Google Sign-In**: Instant play with 1,000 starting coins, daily +200 bonus, emergency +100 refill (when balance < 100, 2h cooldown), and optional Google OAuth (new Google account keeps your guest coins & stats; existing account switches to it).
- **Solo Mode (add-on)**: Local auto-saved single-player puzzles with optional 3-mistake limit, 5 hints, Undo, and 0 coin rewards.
- **Leaderboard & History**: Public tabs for Coins, 1v1 Wins, and Best Streak (Guests tagged as `Guest`), plus personal match history.
- **Notes Mode UI**: Number pad switches to italic, muted, dashed-border `Architects Daughter` pencil typography when Notes is ON; given clues use `Lora` and entered digits use `Source Sans 3`.
- **Light & dark theme**, responsive on phone and desktop, in-app modals and toasts.

## Local Development

```bash
npx wrangler d1 migrations apply sudoku-together --local
npm run dev
```

For optional Google Sign-In locally, copy `.dev.vars.example` to `.dev.vars` and fill in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (authorized redirect URI: `http://localhost:8787/api/auth/google/callback`). Guest play, coins, 1v1, Solo, and Leaderboard all work without Google keys.

## Deploy

1. Create a D1 database: `npx wrangler d1 create sudoku-together` and put its `database_id` in `wrangler.jsonc`.
2. Apply remote migrations: `npx wrangler d1 migrations apply sudoku-together --remote`.
3. (Optional) Set Google OAuth secrets: `npx wrangler secret put GOOGLE_CLIENT_ID` and `npx wrangler secret put GOOGLE_CLIENT_SECRET`.
4. Run `npm run deploy`.

## Documentation

See [docs/README.md](./docs/README.md) for the User Manual, Architecture, How It Works, Code Explainer, API & WebSocket Protocol, Database Schema, reusable Squircle Design System, Deployment Guide, and Retention & Psychology Roadmap.

## Built with

Cloudflare Workers, Durable Objects (`Room` + `Matchmaker`), D1, WebSockets, and plain JavaScript.
