# Deployment — Type Racer

Single-player game hosted on **Cloudflare Pages**: `https://typeracer-6z5.pages.dev`.
No server logic, no database — bots run in the browser and scores live in
each player's `localStorage`.

## 1. Push to GitHub

```bash
git add -A
git commit -m "feat: production build"
git push origin typeracer   # branch: typeracer (the repo's default)
```

Repo: https://github.com/prithvizenin/TypeRacer

## 2. Create the Pages project (one time)

Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** tab →
**Connect to Git** → select `prithvizenin/TypeRacer`, production branch
**`typeracer`**, then set:

| Setting                | Value          |
|------------------------|----------------|
| Project name           | `typeracer`    |
| Build command          | `npm run build` |
| Build output directory | `dist`         |
| Root directory         | `/` (blank)    |

Click **Save and Deploy**. The site goes live at
**https://typeracer-6z5.pages.dev**.

Notes:
- The GitHub App installation must include this repo — if the build log says
  "Fetching repository failed", reconnect the project (Settings → GitHub
  connection) and select `prithvizenin/TypeRacer`.
- The repo's only branch is `typeracer` (no `main` exists) — the production
  branch must be `typeracer`.
- Every push to `typeracer` then rebuilds and redeploys automatically.

## 3. Build locally (what `npm run build` produces)

```bash
npm ci
npm run build        # esbuild -> dist/ (minified JS + CSS, content-hashed names)
```

Output in `dist/`: `index.html`, `app.<hash>.js`, `styles.<hash>.css`,
`manifest.json`. Hashed assets are served immutable for a year; `index.html`
revalidates every 5 min. Fonts load from Google Fonts.

## 4. Manual deploy (alternative, no GitHub connection needed)

```bash
npx wrangler login
npm run build
npx wrangler pages deploy dist --project-name=typeracer
```

## 5. Local development / testing

```bash
npm run serve:prod        # dist/ on :8080 with gzip + security headers
npm run serve:dev         # raw source on :8765 (python http.server)
npm test                  # unit tests (node --test tests/)
```

## Notes / limits

- Scores/progress are stored per-browser (`localStorage`) — no accounts yet.
  Add a KV/D1 + login layer if you want cross-device profiles.
- Because the game is fully client-side, hosting scales trivially: static
  assets are served from Cloudflare's edge worldwide.
- The old Worker (`typeracer.<account>.workers.dev`) can be deleted in the
  dashboard once Pages is live — the game is identical either way.
