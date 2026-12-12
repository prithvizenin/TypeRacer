# Type Racer — Design

**Date:** 2026-12-12
**Status:** Approved approach (canvas game, bots first, online later)

## Intent

A typing race game. Every racer types the same text. A racer's car moves based on how fast — and how cleanly — they type. First to the finish wins.

Why: typing practice is usually lonely and boring. Racing other cars (bots in v1, people in v2) makes speed + accuracy the whole game, and the car gives instant visual feedback.

## What the player sees (v1)

1. **Lobby** — pick car colour, difficulty (field of bots), race length (short ~150 chars / medium ~300 / long ~500).
2. **Countdown** — 3-2-1-GO over the road, all cars on the start line.
3. **Race** — side-view road, 4 lanes (you + 3 bots), parallax background, finish line at the right. Target sentence above the road with live highlighting: correct chars turn green, wrong chars red (with a small shake), current char underlined. Errors do **not** block typing — you can keep going and fix with Backspace.
4. **Results** — finishing position, WPM, accuracy %, mistake count, best clean streak, podium order, "Race again" / "Change car".

### Speed physics (the core rule)

- Car has a real velocity that chases a **target speed** derived from your rolling typing speed (WPM over the last few seconds), multiplied by an **accuracy factor**.
  - Clean fast typing → target speed rises → car visibly accelerates.
  - Mistakes → accuracy factor drops and target speed falls → car bogs down, plus a short stutter animation.
  - Idle / stopped typing → target speed decays to 0 → car coasts to a stop.
- **Streak turbo:** 5+ correct characters in a row → brief boost (flame/exhaust effect, speed burst). Any mistake ends the streak.
- Race progress = characters correctly completed ÷ total characters. The finish line is reached at 100%.
- WPM = (correct chars / 5) ÷ minutes elapsed. Accuracy = correct keystrokes ÷ all keystrokes.

### Bots

3 AI cars, each with a target WPM and human-like behaviour, typing the same text:
- Ease: ~25 / 40 / 55 WPM
- Normal: ~35 / 55 / 80 WPM
- Hard: ~50 / 75 / 105 WPM

Bots vary pace over time (burst, ease off), occasionally "make a mistake" and slow briefly, and finish at their own pace. Difficulty changes the field, not the text.

### Persistence (local only)

Best WPM, total wins, races played, favourite car colour — stored in `localStorage`. No accounts in v1.

## Non-goals (v1)

- Real multiplayer (v2 — see below)
- Accounts, leaderboards, friends, chat
- Mobile virtual keyboard racing (desktop keyboard assumed; layout must still not break on small screens)
- Code/paragraphs with punctuation-heavy text packs beyond built-in sentence sets (quote packs are a later add)

## Approach chosen and why

**Chosen: 2D canvas side-view game.** Cars, road, parallax, and physics in a `<canvas>` game loop. Best feel-per-effort: smooth velocity/animation, easy turbo and slowdown effects, cheap to extend, and the race model (progress % + speed) ports directly to online later.

Rejected:
- **DOM/CSS cars** — easier to start, but jerky motion, awkward physics/turbo effects, poor fit for online sync.
- **3D (Three.js)** — prettiest, but 5–10× the work for v1 and the camera distracts from the typing.

## v2 hook (online, not built now)

Keep v1's race state as simple events — `{progress, speed, finished}` per racer — so a Node + Socket.IO server can later add room codes, live opponents, and server-confirmed finish order (anti-cheat). No redesign needed.

## Constraints / calls made

- **Stack:** single-page browser game, canvas rendering, vanilla JS + Vite-free static build (fast local play, no backend). Sound via WebAudio (engine/keyboard clicks) — mutable.
- **Text:** built-in sentence bank (multiple categories), trimmed of awkward punctuation for v1.
- **Controls:** physical keyboard only for racing; mouse for lobby/buttons.
- **Names:** cosmetic racer names shown on lanes (e.g. "You", bot names per difficulty).

## Success looks like

- A player can open it, pick a car, and finish a race against bots in under a minute.
- Mistakes *feel* like losing speed; a clean streak *feels* like a boost.
- Results screen truthfully explains the win/loss (WPM + accuracy).
- Online rooms can be added in v2 without rewriting the race.

## Build order

1. **Milestone 1 (playable core):** typing capture + highlighting, rolling WPM/accuracy, car velocity physics, 4-lane canvas road, countdown, finish detection.
2. **Milestone 2 (bots + results):** 3 bot racers with varied pace/mistakes, difficulty select, results screen, local stats.
3. **Milestone 3 (polish):** car colours, streak turbo effects, sounds, parallax, sentence bank, pause/restart.

v2 (online rooms) is planned separately after v1 ships.
