# Deployment — Type Racer

Single-player game: **one Cloudflare Worker serving the built static site**
(`dist/`) on `workers.dev`. No server logic, no database — bots run in the
browser and scores live in each player's `localStorage`.

## 1. Push to GitHub

```bash
git add -A
git commit -m "feat: production build"
git push origin typeracer   # branch: typeracer (the repo's default)
```

Repo: https://github.com/prithvizenin/TypeRacer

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

`wrangler.toml` points `[assets]` at `./dist`, so the Worker serves the game
at `https://typeracer.<subdomain>.workers.dev/`.

## 4. Manual deploy (alternative)

```bash
npx wrangler login
npm run build
npx wrangler deploy
```

## 5. Local development / testing

```bash
npm run build
npm run serve:prod        # dist/ on :8080 with gzip + security headers
npm run serve:dev         # raw source on :8765 (python http.server)
npm test                  # unit tests (node --test tests/)
```

## Notes / limits

- Scores/progress are stored per-browser (`localStorage`) — no accounts yet.
  Add a KV/D1 + login layer if you want cross-device profiles.
- Because the game is fully client-side, hosting scales trivially: static
  assets are served from Cloudflare's edge worldwide.
