<p align="center">
  <img src="assets/social-preview.png" alt="Sudoku Together" width="760">
</p>

# Sudoku Together

Play Sudoku live with friends, race in 1v1 duels, or solve solo puzzles. No sign-up needed.

## What It Is For

Most Sudoku sites are solo and full of ads. Sudoku Together gives you a calm paper-style board where you can play right away with friends or by yourself.

## Key Features

- **Co-op Rooms (2–4 players):** Share a 4-letter code, wait in the lobby, talk with voice chat, and solve one board together. Each player has their own color.
- **1v1 Duels:** Two separate boards with the same puzzle. You only see the other player's filled squares, percent bar, and mistakes. Bet free virtual coins (`Free`, `100`, `200`, `500`, `1000`) — winner takes all.
- **Quick Match & Bot Practice:** Match with another online player or practice free against a bot.
- **Daily Puzzle & Solo Mode:** One shared puzzle every day with a share card, plus auto-saved solo puzzles.
- **Virtual Coins, Shop & Ranks:** Start with `1,000` coins, unlock skins, ink colors, and win effects, and climb Elo ranks (`Bronze` to `GM`).
- **Simple Extras:** Pencil notes with a clear pencil font, Undo, Fast (`digit-first`) input, sound effects, quick reactions (`GG`, `Nice`, `Close!`, `Again!`), light/dark mode, and smooth squircle corners.

## How It Works (Short Version)

1. Open the app — you get a guest profile and `1,000` virtual coins automatically.
2. Pick a mode (**Co-op**, **1v1 Duel**, **Daily**, or **Solo**).
3. Your browser talks to Cloudflare Workers and Durable Objects for live rooms and WebSockets. Coins, matches, ranks, and streaks are saved in a Cloudflare D1 database.

## Tech Stack

- **Frontend:** Plain HTML, CSS, and JavaScript (no build step)
- **Backend:** Cloudflare Workers, Durable Objects, WebSockets
- **Database:** Cloudflare D1 (SQLite)
- **Voice Chat:** Browser WebRTC (direct peer-to-peer audio in Co-op)

## Project Structure

```text
sudoku-together/
├── assets/          # Preview image
├── docs/            # Full simple-English documentation
├── migrations/      # Database table setup files
├── public/          # Web pages, styles, scripts, and Sudoku engine
├── src/             # Server code (rooms, duels, matchmaking, database, shop)
├── wrangler.jsonc   # Cloudflare config
└── README.md
```

## Full Documentation

Start at [docs/INDEX.md](./docs/INDEX.md) for the user guide, code explanation, math, database tables, API reference, security notes, and setup guide.
