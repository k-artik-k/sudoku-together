# Deployment & Operations

Simple steps to run locally or deploy to Cloudflare.

## Run Locally

```bash
# 1. Apply all 3 database migrations locally
npx wrangler d1 migrations apply sudoku-together --local

# 2. Start the local server on http://localhost:8787
npm run dev
```

Local data is saved inside `.wrangler/state/` (gitignored).

## Deploy to Cloudflare

The remote D1 database is already configured in `wrangler.jsonc` (`sudoku-together`, ID `726e0410-6dfc-47de-9563-6ba1c08dd1ac`).

```bash
# 1. Apply any new migrations to the live database
npx wrangler d1 migrations apply sudoku-together --remote

# 2. Deploy Worker, Durable Objects, and public/ assets
npm run deploy
```

Live URL: `https://sudoku-together.kartikk.workers.dev`.

## Turning Google Sign-In Back On Later

The server routes (`/api/auth/google`, `/api/auth/google/callback`, `/api/auth/logout`) are already built. Only the UI button in `public/addons.js` is hidden.

1. Create OAuth 2.0 Web credentials in Google Cloud Console with redirect URLs:
   - `http://localhost:8787/api/auth/google/callback`
   - `https://<your-worker-domain>/api/auth/google/callback`
2. Set secrets:
   - Local: copy `.dev.vars.example` to `.dev.vars` and fill in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
   - Live: `npx wrangler secret put GOOGLE_CLIENT_ID` and `npx wrangler secret put GOOGLE_CLIENT_SECRET`.
3. Add the **Continue with Google** button back inside `openProfileModal()` in `public/addons.js`.

## Common Fixes

- **Port `8787` busy:** Run `netstat -ano | Select-String ':8787'` on Windows and stop the old `workerd` process, or use `npx wrangler dev --port 8788`.
- **Error `no such table: users` locally:** Run `npx wrangler d1 migrations apply sudoku-together --local`.
- **Old UI showing in browser:** Hard refresh (`Ctrl+Shift+R`).
- **Cloudflare GitHub Auto-Build failing:** Run `npx wrangler deploy` manually, or update your Workers Builds token in the Cloudflare dashboard so it has D1 permissions.
