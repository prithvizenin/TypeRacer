# Deployment — Type Racer

Production = **static site on Cloudflare Pages** + **multiplayer Worker
(Durable Objects)**. One repo, two Cloudflare pieces, no database needed
(scores live in each player's browser).

## 1. Push to GitHub

```bash
git add -A
git commit -m "feat: production build + multiplayer (matchmaking, anti-cheat)"
git push origin typeracer   # or your default branch
```

## 2. Build the static site (what Pages serves)

```bash
npm ci
npm run build        # esbuild -> dist/ (minified JS + CSS, content-hashed names)
```

Output in `dist/`: `index.html`, `app.<hash>.js`, `styles.<hash>.css`,
`manifest.json`. Hashed assets are served immutable for a year; `index.html`
revalidates every 5 min. Fonts load from Google Fonts.

## 3. Cloudflare Pages (static site)

- Connect the GitHub repo in Pages; set **build command** `npm run build`,
  **output directory** `dist`.
- Every push redeploys automatically.

## 4. Cloudflare Worker (multiplayer)

Files: `worker/index.js`, `worker/rooms.js`, shared logic in `server/room.js`.

```bash
npx wrangler login
npx wrangler deploy
```

`wrangler.toml` binds:
- `ROOMS` → `RoomDO` — one Durable Object per 4-player race room.
- `MATCHMAKER` → `MatchmakerDO` — assigns players to rooms; rooms fill with
  bots after 4s if humans don't arrive, so races always start fast.

**Scaling to thousands:** Durable Objects scale horizontally by design —
Cloudflare instantiates as many room objects as there are races. The server
is authoritative: it picks the race text, stamps finishes, and clamps
claimed progress to what's physically plausible (≤260 WPM since the green
light), so a hacked client can't teleport to the finish.

Client connects to `wss://<your-worker>/ws` (same path on Pages if you route
the Worker in front; otherwise append `?ws=wss://...` — see `src/online.js`).

## 5. Local development / testing (no Cloudflare account needed)

```bash
npm run build
npm run serve:prod        # dist/ on :8080 with gzip + security headers
node server/node-server.mjs   # multiplayer on ws://localhost:8787/ws

# load test (simulated racers)
node scripts/load-test.mjs 1000 ws://localhost:8787/ws
```

The Node server and the Worker use the **same room logic and protocol**
(`server/room.js`), so local behaviour matches production.

## Notes / limits

- Scores/progress are stored per-browser (`localStorage`) — no accounts yet.
  Add a KV/D1 + login layer if you want cross-device profiles.
- The matchmaker currently routes new players to the fullest open room;
  for very large spikes, shard `MatchmakerDO` by region (`idFromName(region)`).
- Offline bot races always work without any server.
