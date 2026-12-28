# Limitations & Known Issues

Verified limits in the current version of **Sudoku Together**.

## Product & Feature Limits

- **No cross-device account login in UI:** Google Sign-In UI is intentionally hidden for now. Clearing browser cookies loses access to your guest coins, rank, streak, and unlocked skins.
- **No text chat:** Only 4 preset reactions (`GG`, `Nice`, `Close!`, `Again!`) and optional Co-op voice chat exist.
- **No TURN server for Co-op voice:** WebRTC uses public Google STUN servers only. Very strict school/office NAT firewalls may block direct peer-to-peer voice audio.
- **No private room Elo filter:** Only Quick Match uses the `±150` Elo / `8s` window. Private duels accept anyone with the code.
- **Daily puzzle lives on client:** Daily boards are generated locally with a seeded PRNG and completion is saved per user, with no shared global daily leaderboard yet.

## Technical Limits

- **Matchmaker queue is in memory:** Active Quick Match entries live inside a single global `Matchmaker` Durable Object's RAM (`this.entries`). If Cloudflare restarts that DO while someone is waiting, they simply click **Quick Match** again.
- **Cloudflare GitHub Auto-Build failure:** `Workers Builds: sudoku-together` passed on `bf2769d` (before `wrangler.jsonc` added D1 + `Matchmaker` `v2`), then failed on later commits even though local `npx wrangler deploy` succeeds cleanly. The Workers Builds CI token in the Cloudflare dashboard likely needs updated D1 permissions (unverified — dashboard build logs require account login). Manual `npx wrangler deploy` works cleanly.
- **No automated browser UI test suite:** Backend API, WebSocket, D1 escrow, Elo, shop, and waiting-lobby logic were verified with Node scripts; live Chrome visual checks could not run automatically because Chrome remote debugging was off.
- **Co-op lobby host transfer:** If the Co-op host leaves while waiting, `hostSlot` falls back automatically to the lowest remaining slot. That works, though the new host has no sound alert that they became host.
- **No ESLint/TypeScript step:** The project uses plain JS with zero build step, checked with `node --check`.
