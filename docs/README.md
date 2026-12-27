# Sudoku Together — Documentation

Complete reference for users, contributors, and operators of **Sudoku Together**: a real-time multiplayer Sudoku app built on **Cloudflare Workers**, **Durable Objects**, **D1**, **WebSockets**, and **zero-build vanilla JS/CSS**.

## Contents

| Guide | What it covers |
| --- | --- |
| [User Manual](./user-manual.md) | Every mode (Co-op, 1v1 Quick Match / Private / Bot, Solo), Notes mode, Undo, Wallet, Leaderboard, keyboard shortcuts, and themes |
| [Architecture](./architecture.md) | System topology, Cloudflare bindings, request routing, Durable Object lifecycle, and Mermaid diagrams |
| [How It Works](./how-it-works.md) | Puzzle generation & uniqueness solver, blind 9×9 silhouette privacy, atomic coin escrow & settlement, 3-mistake rule, 30s disconnect alarm, and Matchmaker queue |
| [Code Explainer](./code-explainer.md) | File-by-file, function-by-function walkthrough of the entire codebase |
| [API & Protocol](./api-and-protocol.md) | Every HTTP endpoint and WebSocket message schema (Co-op, Duel, Queue) |
| [Database Schema](./database.md) | Cloudflare D1 tables, constraints, indexes, atomic batch transactions, and ledger idempotency |
| [Design System (Squircles)](./design-system.md) | Reusable Apple-style continuous squircle CSS/JS system, tokens, math, Notes typography, and how to carry it into other apps |
| [Deployment & Operations](./deployment-and-ops.md) | Local dev, remote D1 setup, migrations, optional Google OAuth re-enable steps, security model, and troubleshooting |
| [Retention & Product Psychology](./retention-and-psychology.md) | Behavioral psychology analysis and prioritized roadmap for ethical engagement, habit loops, and juice |

## Quick Start

```bash
npx wrangler d1 migrations apply sudoku-together --local
npm run dev
```

Open `http://localhost:8787`. No API keys or build step required.
