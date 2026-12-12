# Deployment — Type Racer

Production = **one Cloudflare Worker** serving the built static site **and**
the multiplayer WebSocket (same origin, `workers.dev`), with Durable Objects
for rooms. No database needed (scores live in each player's browser).

## 1. Push to GitHub

```bash
git add -A
git commit -m "feat: production build + multiplayer (matchmaking, anti-cheat)"
git push origin typeracer   # branch: typeracer (the repo's default)
```

## 2. Build the static site (what the Worker serves as assets)

```bash
npm ci
npm run build        # esbuild -> dist/ (minified JS + CSS, content-hashed names)
```

Output in `dist/`: `index.html`, `app.<hash>.js`, `styles.<hash>.css`,
`manifest.json`. Hashed assets are served immutable for a year; `index.html`
revalidates every 5 min. Fonts load from Google Fonts.

## 3. Cloudflare Workers Builds (git-connected, automatic)

Dashboard → Workers & Pages → the **typeracer** project → Settings:

- **Production branch:** `typeracer` (the repo has no `main`)
- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`
- **Root directory:** `/`

Every push to `typeracer` then rebuilds and redeploys. The GitHub App
installation must include this repo — if the build log says
"Fetching repository failed", reconnect the project (Settings → GitHub
connection) and select `prithvizenin/TypeRacer`.

## 4. Cloudflare Worker (site + multiplayer, one origin)

Files: `worker/index.js`, `worker/rooms.js`, shared logic in `server/room.js`.
`wrangler.toml` binds the `[assets]` directory (`./dist`) so the Worker
serves the game at `https://typeracer.<subdomain>.workers.dev/` and the
matchmaker at `wss://…workers.dev/ws` — the client connects same-origin
automatically (see `src/online.js`).

```bash
npx wrangler login
npx wrangler deploy
```

- `ROOMS` → `RoomDO` — one Durable Object per 4-player race room.
- `MATCHMAKER` → `MatchmakerDO` — assigns players to rooms; rooms fill with
  bots after 4s if humans don't arrive, so races always start fast.

**Scaling to thousands:** Durable Objects scale horizontally by design —
Cloudflare instantiates as many room objects as there are races. The server
is authoritative: it picks the race text, stamps finishes, and clamps
claimed progress to what's physically plausible (≤260 WPM since the green
light), so a hacked client can't teleport to the finish.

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
