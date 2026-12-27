# Deployment & Operations

## Local Development

```bash
# 1. Apply D1 schema locally (one-time or after new migrations)
npx wrangler d1 migrations apply sudoku-together --local

# 2. Start dev server on http://localhost:8787
npm run dev
```

Local state (D1 + Durable Object SQLite) persists inside `.wrangler/state/` (gitignored).

## Production Deployment (Cloudflare)

1. Create the remote D1 database:
   ```bash
   npx wrangler d1 create sudoku-together
   ```
2. Copy the returned `database_id` into `wrangler.jsonc` (replacing the placeholder UUID).
3. Apply migrations to production:
   ```bash
   npx wrangler d1 migrations apply sudoku-together --remote
   ```
4. Deploy Worker + Durable Objects + static assets:
   ```bash
   npm run deploy
   ```

## Re-enabling Google Sign-In Later

The backend OAuth PKCE flow in `src/db.js` and `src/index.js` is already wired and tested syntactically; only the UI button in `public/addons.js` (`openProfileModal`) was hidden. To turn it back on:
1. Create OAuth 2.0 Web credentials in Google Cloud Console with redirect URIs:
   - `http://localhost:8787/api/auth/google/callback`
   - `https://<your-worker-domain>/api/auth/google/callback`
2. Set secrets:
   - Local: copy `.dev.vars.example` to `.dev.vars` and fill in `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET`.
   - Prod: `npx wrangler secret put GOOGLE_CLIENT_ID` and `npx wrangler secret put GOOGLE_CLIENT_SECRET`.
3. Restore the **Continue with Google** button in `openProfileModal()` inside `public/addons.js` pointing to `/api/auth/google`.

## Security Checklist

- `solution` is never transmitted in Co-op or 1v1 snapshots.
- 1v1 puzzles are generated exclusively server-side.
- Opponent 1v1 progress contains only neutral `'0'|'1'|'2'` mask cells (no digits, no wrong flags).
- Session tokens are random 256-bit values stored only as SHA-256 hashes in D1; cookies are `HttpOnly; SameSite=Lax` (+ `Secure` on HTTPS).
- Incoming `x-st-user-*` headers are stripped before attaching verified identity on WebSocket upgrades.
- Escrow uses `CHECK (coins >= 0)` inside atomic `db.batch()` transactions; settlements use deterministic `coin_ledger` primary keys.
- Public leaderboard never returns `email`, `google_sub`, or session data.

## Troubleshooting

- **Port `8787` busy**: Check with `netstat -ano | Select-String ':8787'` (Windows) and terminate the stale `workerd` process, or run `npx wrangler dev --port 8788`.
- **Table missing locally (`no such table: users`)**: Run `npx wrangler d1 migrations apply sudoku-together --local`.
- **Stale UI in browser**: Hard refresh (`Ctrl+Shift+R`).
- **Squircle fallback inspection**: In DevTools console, run `CSS.supports('corner-shape', 'squircle')` to see whether your browser uses the native CSS path or the SVG superellipse fallback.
