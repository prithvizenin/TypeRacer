<p align="center">
  <img src="favicon.svg" width="96" alt="Type Racer checkered flag">
</p>

<h1 align="center">🏎️ Type Racer</h1>

<p align="center"><b>Type fast, drive faster.</b><br>
A single-player 3D typing race game — your keyboard skills drive the car.</p>

<p align="center">
  <a href="https://typeracer-6z5.pages.dev"><b>▶ Play now at typeracer-6z5.pages.dev</b></a>
</p>

---

Your car only moves when you type correctly. Mistakes bog it down, backspace
fixes them, and streaks unlock turbo. Every race is a different surprise:
random bot difficulty, a random car model for each opponent, and a fresh
4-sentence text — always medium length.

## 🎮 How to play

- **Just type** the text shown exactly as written when the light turns green.
  The car can never get ahead of your correctly-typed progress.
- 🔥 **Streak turbo** — 5 correct characters in a row boosts your car.
- 🚀 **NOS (Enter, once per race)** — skips the current word and gives your
  car a surge. Skipped words earn no WPM credit, and NOS can't fake a finish.
- ⏸️ **Pause** with `Esc`. **Backspace** fixes mistakes.
- 🏆 Earn **points, levels and milestone titles**; chase the daily
  challenges and finish ahead of the rare boss **👑 Wampus Rex** for a bonus.

## 🚗 Cars & trails

Pick from **4 car models** with distinct silhouettes — Falcon GT (fastback),
Viper X (muscle), Comet R (low wedge supercar), Tempest S (open roadster).
Bots pick a random model every race. Earnable trails (Binary, Flames, Nitro
Glow, Rainbow) unlock as you bank points.

## 🛠️ Tech

Vanilla HTML/CSS/JS (ES modules) + **Three.js** for the 3D track, cars,
nameplates, trails and particles. **WebAudio** engine/skid/fanfare sounds.
No build framework at runtime — esbuild only bundles for production.
Progress and stats live in the browser (`localStorage`); the file works fully
offline once loaded.

Optimised to stay smooth on weak hardware: capped pixel ratio, lean shadow
maps, particle counts that scale down, and DOM updates gated to actual
changes. Phones/tablets are **blocked outright** with a "desktop only"
message — typing is the game, so the site can't be played on touch devices
at all.

## 🚀 Run locally

```bash
npm ci
npm run serve:dev     # raw source on http://localhost:8765
```

Production build + local prod server:

```bash
npm run build         # esbuild -> dist/ (hashed, minified assets)
npm run serve:prod    # dist/ on http://localhost:8080
npm test              # unit tests (node --test tests/)
```

## ☁️ Deployment

Hosted on **Cloudflare Pages** — every push to the `typeracer` branch
rebuilds and redeploys automatically (build `npm run build`, output `dist`).
See [DEPLOY.md](DEPLOY.md) for the full setup.

## 📁 Project layout

```
index.html        page shell (menu, HUD, race, results)
styles.css        all UI styling
src/main.js       game loop, input, menu/race/results wiring
src/render3d.js   Three.js scene: track, cars, trails, nameplates
src/stats.js      typing stats (accuracy, streak, WPM, progress)
src/physics.js    car speed/progress physics, NOS surge
src/bots.js       bot drivers (pace/mistake simulation)
src/texts.js      sentence bank + race text picker (4 sentences)
src/storage.js    points, levels, titles, daily challenges, settings
src/audio.js      WebAudio engine/wind/skid/fanfare synthesis
scripts/build.mjs production bundle (hashed assets -> dist/)
tests/            node unit tests
```

## 📄 License

MIT — see the repo files. Built for the love of fast fingers. 🏁
