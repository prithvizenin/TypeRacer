# Type Racer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable 2D canvas typing race — you vs 3 bots over the same text, where clean fast typing accelerates your car and mistakes slow it down.

**Architecture:** Static browser game, no backend in v1. Pure game-logic modules (typing stats, car physics, bot pace, text bank) with DOM/canvas rendering on top, so logic is unit-testable in Node and the race state (`progress`, `speed`, `finished`) stays shaped for v2 online sync (Socket.IO room codes, server-confirmed finish).

**Tech Stack:** Vanilla HTML/CSS/JS (ES modules), `<canvas>` rendering, `requestAnimationFrame`, WebAudio for sounds, `localStorage` for stats. No framework, no build step required to play (open `index.html` via a static server).

**Spec:** `docs/superpowers/specs/2026-12-12-typeracer-design.md`

## Global Constraints

- Desktop physical keyboard is the racing input; mouse only for lobby/buttons. Layout must not break on small screens.
- Mistakes never block typing: wrong chars are allowed, shown red, fixable with Backspace.
- WPM = (correct chars / 5) ÷ minutes elapsed. Accuracy = correct keystrokes ÷ all keystrokes.
- Streak turbo: 5+ correct in a row = boost; any mistake ends the streak.
- No accounts/leaderboards/chat in v1. Persistence is `localStorage` only.
- Race progress = correctly completed chars ÷ total chars; finish at 100%.
- Canvas frame loop must keep car motion smooth (velocity chases target speed; no teleporting except to start line).

## Review Focus

1. **Mistypes early then fixes them:** correcting with Backspace must restore accuracy/streak credit without double-counting progress or leaving the car stuck slow. → Task 2 tests.
2. **Stops typing mid-race:** car must coast to a stop (target speed decays), bots keep racing — player can resume, race does not end or soft-lock. → Task 3 test.
3. **Backspace past the start / empty input:** pressing Backspace at position 0, or holding keys / pressing modifiers (Ctrl, Alt) — no crash, no negative progress, no phantom keystrokes. → Task 2 tests.
4. **Fastest bot finishes before player:** race must still end with a correct results/podium order; player finishing after bots / never finishing (quit) must show sensible results, not hang. → Task 5 tests.
5. **Window resize / tab hidden mid-race:** canvas resizes without stretching cars/text; a hidden tab (rAF paused) must not teleport cars or inflate WPM on return (clamp delta-time). → Task 4/6 checks.

## File Structure

- `index.html` — page shell: lobby, race HUD, canvas, results overlay, script entry.
- `styles.css` — all layout/theme (road HUD, text highlighting, buttons, responsive rules).
- `src/texts.js` — sentence bank + `pickText(length)` for short/medium/long races.
- `src/stats.js` — pure typing stats: keystroke handling, rolling WPM, accuracy, streak, progress.
- `src/physics.js` — pure car velocity: target speed from WPM × accuracy, accel/decel chase, turbo boost, mistake stutter.
- `src/bots.js` — bot definitions per difficulty + pace/mistake simulation producing progress over time.
- `src/render.js` — canvas drawing: road, lanes, cars, parallax background, finish line, turbo/stutter effects.
- `src/audio.js` — WebAudio beeps/clicks/engine hum, mute toggle.
- `src/storage.js` — `localStorage` stats (best WPM, wins, races, colour).
- `src/main.js` — wiring: lobby → countdown → race loop → results; keyboard capture.
- `tests/stats.test.js`, `tests/physics.test.js`, `tests/bots.test.js`, `tests/texts.test.js` — Node tests (`node --test`).

---

### Task 1: Project shell + text bank

**Files:**
- Create: `index.html`, `styles.css` (minimal shell), `src/texts.js`
- Test: `tests/texts.test.js`

**Interfaces:**
- Produces: `pickText(length: 'short'|'medium'|'long', rng?: () => number): string` — returns trimmed sentence(s) with target char counts approx short 120–180, medium 280–340, long 480–560, no leading/trailing space, no double spaces.
- Produces DOM ids: `#lobby`, `#race`, `#results`, `#track` (canvas), `#target-text`, `#typed-input` (hidden capture), buttons `#start-btn`, `#again-btn`, `#change-btn`.

- [ ] **Step 1: Write failing test**

```js
// tests/texts.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickText } from '../src/texts.js';

test('short/medium/long lengths are in range and clean', () => {
  const ranges = { short: [120, 180], medium: [280, 340], long: [480, 560] };
  for (const [k, [lo, hi]] of Object.entries(ranges)) {
    const t = pickText(k, () => 0.42);
    assert.ok(t.length >= lo && t.length <= hi, `${k}: ${t.length}`);
    assert.equal(t, t.trim());
    assert.ok(!t.includes('  '));
  }
});
test('empty/unknown length falls back to medium', () => {
  assert.ok(pickText('nope').length >= 280);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/texts.test.js`
Expected: FAIL — cannot find module `../src/texts.js`

- [ ] **Step 3: Implement `src/texts.js` + shell**

Sentence bank of ≥18 plain sentences (varied lengths, light punctuation). `pickText` shuffles (via injected `rng`, default `Math.random`), joins with single spaces until within the length range's upper bound, then trim. Create `index.html` with the ids above and a minimal `styles.css`; load `src/main.js` as module (stub for now).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/texts.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git init -q 2>/dev/null; git add index.html styles.css src/texts.js tests/texts.test.js
git commit -m "feat: page shell and sentence bank"
```

---

### Task 2: Typing stats (correctness, streak, WPM, accuracy)

**Files:**
- Create: `src/stats.js`
- Test: `tests/stats.test.js`

**Interfaces:**
- Produces: `createRaceStats(text: string, now?: () => number)` returning an object with:
  - `typeChar(ch: string): {correct: boolean}` — records keystroke at current index vs `text[index]`; advances index; updates streak (reset on mistake), counts, mistake log; starts timer on first keystroke.
  - `backspace(): void` — moves index back one (no-op at 0), clears that char's correctness and its mistake credit if it was wrong; does not erase keystroke counters used for accuracy except removing the mistake flag for the fixed char.
  - `snapshot(atMs?: number): {index, correct, mistakes, accuracy, wpm, streak, bestStreak, progress, finished, elapsedMs}` where `progress = correctCompletedChars / text.length`, `finished` when every char is correct-typed to the end.
  - `charState(i): 'pending'|'correct'|'wrong'` for highlighting.
- Consumes: nothing.

- [ ] **Step 1: Write failing tests**

```js
import { createRaceStats } from '../src/stats.js';

test('correct typing advances, wpm and accuracy', () => {
  let t = 0; const s = createRaceStats('hello world', () => t);
  'hello world'.split('').forEach(c => s.typeChar(c));
  const snap = s.snapshot(6000); // 6s, 11 chars => 2.2 words => 22 wpm
  assert.equal(snap.progress, 1); assert.equal(snap.accuracy, 1);
  assert.ok(Math.abs(snap.wpm - 22) < 1e-9); assert.equal(snap.finished, true);
});

test('mistake does not block, backspace fixes without negative progress', () => {
  const s = createRaceStats('ab', () => 0);
  s.backspace(); // at 0: no-op, no crash
  assert.equal(s.typeChar('x').correct, false);
  assert.equal(s.charState(0), 'wrong');
  s.backspace();
  assert.equal(s.charState(0), 'pending');
  assert.equal(s.typeChar('a').correct, true);
  const snap = s.snapshot(0);
  assert.equal(snap.index, 1); assert.ok(snap.progress <= 1); assert.ok(snap.progress >= 0);
});

test('streak resets on mistake, best streak kept', () => {
  const s = createRaceStats('abcdef', () => 0);
  'abcxde'.split('').forEach(c => s.typeChar(c)); // x wrong at index 3
  const snap = s.snapshot(0);
  assert.equal(snap.bestStreak, 3); assert.equal(snap.streak, 2); // d,e after fix? no fix: d,e correct => streak 2
});
```

Note: in test 3 the streak after `abcxde` is 2 (`d`,`e` typed correctly after the wrong `x`), best is 3 — assert exactly that.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/stats.test.js`
Expected: FAIL — module not found

- [ ] **Step 3: Implement `src/stats.js`**

Per-char state array; keystroke counters (`totalKeys`, `correctKeys`); rolling WPM: keep timestamps of correct keystrokes in last 5s window — `rollingWpm = (correctInWindow/5) / (windowMinutes)`. `snapshot.wpm` uses total elapsed; also expose `rollingWpm` for physics. Timer starts on first keystroke. Ignore `ch.length !== 1` inputs in `typeChar` (return `{correct:false}` without counting — handles modifiers/Dead keys).

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/stats.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/stats.js tests/stats.test.js
git commit -m "feat: typing stats with streak and accuracy"
```

---

### Task 3: Car physics (speed follows clean typing)

**Files:**
- Create: `src/physics.js`
- Test: `tests/physics.test.js`

**Interfaces:**
- Produces: `createCar(): {...}` and `stepCar(car, dtMs, input)` where `input = {rollingWpm, accuracy, streak, mistakeThisFrame: boolean}`.
  - `car = {x, speed, targetSpeed, boosting, stutterMs}` in units: `x` = progress fraction 0..1 mapped later to pixels by renderer; `speed` samples/sec fraction.
  - Target speed (fraction/sec) = `WPM_TO_FRACTION * rollingWpm * accuracyMultiplier(accuracy)`; define `WPM_TO_FRACTION = 1 / (charsNeededForTypicalText)` — instead map WPM to a finish-time intuition via constant `BASE`: at 40 WPM clean on a medium text the car finishes in ~90s. Piecewise: `target = clamp(rollingWpm / 600, 0, 0.05)` per second × accuracy factor `0.4 + 0.6*accuracy`, ×1.6 if `streak>=5` (boost).
  - `stepCar` eases `speed` toward target with accel limit; on `mistakeThisFrame` sets `stutterMs=180` during which target is halved and speed drops faster.
  - Exposes `car.x += speed * dtSec`, clamped 0..1.
- Consumes: `stats.snapshot()` fields (Task 2).

- [ ] **Step 1: Write failing tests**

```js
import { createCar, stepCar } from '../src/physics.js';

test('clean fast typing accelerates', () => {
  const car = createCar();
  for (let i=0;i<60;i++) stepCar(car, 100, {rollingWpm:80, accuracy:1, streak:0, mistakeThisFrame:false});
  assert.ok(car.speed > 0.005 && car.x > 0);
});
test('stopping typing coasts to stop', () => {
  const car = createCar();
  stepCar(car, 16, {rollingWpm:80, accuracy:1, streak:0, mistakeThisFrame:false});
  const v = car.speed;
  for (let i=0;i<300;i++) stepCar(car, 100, {rollingWpm:0, accuracy:1, streak:0, mistakeThisFrame:false});
  assert.ok(car.speed < v * 0.05);
});
test('mistake stutter reduces speed vs clean same wpm', () => {
  const a = createCar(), b = createCar();
  for (let i=0;i<30;i++) {
    stepCar(a, 100, {rollingWpm:60, accuracy:1, streak:0, mistakeThisFrame:false});
    stepCar(b, 100, {rollingWpm:60, accuracy:0.7, streak:0, mistakeThisFrame:i===15});
  }
  assert.ok(a.x > b.x); assert.ok(b.stutterMs >= 0);
});
test('streak >=5 boosts target', () => {
  const a=createCar(), b=createCar();
  for (let i=0;i<30;i++) {
    stepCar(a,100,{rollingWpm:60,accuracy:1,streak:5,mistakeThisFrame:false});
    stepCar(b,100,{rollingWpm:60,accuracy:1,streak:0,mistakeThisFrame:false});
  }
  assert.ok(a.x > b.x);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/physics.test.js`
Expected: FAIL — module not found

- [ ] **Step 3: Implement `src/physics.js`**

Constants exported: `WPM_TO_FRACTION_PER_SEC = 1/600` (60 WPM ⇒ 0.1/sec before factors — tune so medium race ≈ 60–90s at 40 WPM; assert only relative ordering in tests, not absolute times). Accel limit `0.02 /sec²`, decel `0.04 /sec²`. Clamp `dtMs` to ≤100ms inside `stepCar` (tab-hidden protection, Review Focus #5).

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/physics.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/physics.js tests/physics.test.js
git commit -m "feat: car physics from clean typing speed"
```

---

### Task 4: Canvas renderer (road, lanes, cars, parallax)

**Files:**
- Create: `src/render.js`
- Modify: `index.html` (canvas sizing), `styles.css`
- Test: manual + a smoke check (no unit test for pixels; verify by opening page)

**Interfaces:**
- Produces: `createRenderer(canvas)` → `{ resize(), draw(state) }` where `state = {cars: [{x, speed, color, name, isPlayer, boosting, stutterMs}], countdown?: number|null}`.
- Consumes: car objects from Task 3 (player) and Task 5 (bots) — only needs `x` (0..1), `color`, `name`, `isPlayer`, `boosting`, `stutterMs`.
- Draws: sky/ground, scrolling dashes + background silhouettes by cumulative max speed, 4 lanes with name labels, car sprites as rounded shapes with wheels (wheel spin ∝ speed), exhaust flames when boosting, shake when `stutterMs>0`, checkered finish line at `x=1`, start line at 0.

- [ ] **Step 1: Implement `createRenderer`**

Canvas sized to container with `devicePixelRatio` scaling; `resize()` on window resize. Lane height = canvas height / lanes. World scroll offset derived from player's `x` so player stays visible early, finish line enters view near x→1 (map track length to ~2.2× canvas width).

- [ ] **Step 2: Wire a static preview**

Temporarily draw 4 cars at fixed x positions from `main.js` stub. Run `npx serve .` (or `python3 -m http.server`), open page, screenshot-check: lanes/labels readable, no stretch on resize (Review Focus #5).

- [ ] **Step 3: Commit**

```bash
git add src/render.js index.html styles.css src/main.js
git commit -m "feat: canvas renderer for road and cars"
```

---

### Task 5: Bots + race orchestration (milestone 1 playable, milestone 2 complete)

**Files:**
- Create: `src/bots.js`, `src/main.js` (full wiring), `src/storage.js`, `src/audio.js`
- Test: `tests/bots.test.js`

**Interfaces:**
- Consumes: `pickText` (T1), `createRaceStats` (T2), `createCar/stepCar` (T3), `createRenderer` (T4).
- Produces: `BOT_FIELDS = {easy:[25,40,55], normal:[35,55,80], hard:[50,75,105]}` (target WPMs) and `createBot(targetWpm, rng)` → `{name, update(dtMs, textLength): {progress, speed, finished}}` with bursts/pauses and occasional mistake-slowdowns; bot progress uses the same fraction/sec mapping as `physics.js` (`targetWpm/600` base, varied ±25%, mistake windows ×0.5 for ~1s).
- `main.js` owns: lobby reads (colour, difficulty, length) → `pickText` → stats + player car + 3 bots → countdown overlay (3s, input locked) → rAF loop (clamped dt ≤100ms) feeding renderer + HUD (WPM, accuracy, streak, progress) → finish when player `finished` or all bots finished or player quits → results (position ordered by finish time, then progress; your WPM/accuracy/mistakes/best streak) → save stats via `storage.js` → again/change buttons.
- Keyboard: `keydown` on window during race; printable single chars → `stats.typeChar`; `Backspace` → `stats.backspace()` (+ `preventDefault`); ignore repeats for modifiers (stats already guards `length!==1`). Mistake detected via `typeChar` result → pass `mistakeThisFrame` once to physics and play error blip. Streak≥5 → boost flag + sound.
- `storage.js`: `loadStats()/saveResult({wpm,won})` under key `typeracer.stats.v1`, default zeros.
- `audio.js`: tiny WebAudio bleeps (key ok/error/boost/finish), `setMuted(bool)`; created on first user gesture.

- [ ] **Step 1: Write failing bot tests**

```js
import { createBot, BOT_FIELDS } from '../src/bots.js';

test('bot progresses and finishes a medium text in plausible time', () => {
  const bot = createBot(50, () => 0.5);
  let t = 0, last = bot.update(0, 300);
  while (!last.finished && t < 600000) { t += 100; last = bot.update(100, 300); }
  assert.equal(last.finished, true);
  assert.ok(t > 30000 && t < 300000, `finish ms ${t}`);
});
test('fields are ascending triples', () => {
  for (const ws of Object.values(BOT_FIELDS)) {
    assert.equal(ws.length, 3); assert.ok(ws[0] < ws[1] && ws[1] < ws[2]);
  }
});
test('faster bot beats slower bot on same rng', () => {
  const fast = createBot(100, () => 0.5), slow = createBot(20, () => 0.5);
  let tf=0, ts=0, lf, ls;
  do { tf+=100; lf=fast.update(100,300);} while(!lf.finished && tf<600000);
  do { ts+=100; ls=slow.update(100,300);} while(!ls.finished && ts<600000);
  assert.ok(tf < ts);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/bots.test.js`
Expected: FAIL — module not found

- [ ] **Step 3: Implement `bots.js`, `storage.js`, `audio.js`, full `main.js` (lobby/countdown/loop/results)**

Names per bot lane (e.g. `Ada`, `Bolt`, `Comet`). HUD updates each frame from `stats.snapshot`. Results podium sorted by finish timestamp then progress (Review Focus #4); "Race again" reuses settings with a fresh `pickText`.

- [ ] **Step 4: Run all tests**

Run: `node --test tests/`
Expected: PASS (all suites)

- [ ] **Step 5: Playtest check**

Serve and play a full race: countdown locks input, cars move only while typing cleanly, mistakes visibly slow + shake, streak flames appear, bots finish at varied times, results match typed accuracy. Fix any console errors.

- [ ] **Step 6: Commit**

```bash
git add src/bots.js src/storage.js src/audio.js src/main.js tests/bots.test.js index.html styles.css
git commit -m "feat: bots, race loop, results, local stats"
```

---

### Task 6: Polish (milestone 3)

**Files:**
- Modify: `styles.css`, `src/render.js`, `src/main.js`, `index.html` (mute button, pause/restart)
- Test: manual playtest checklist

**Interfaces:**
- Consumes/produces: same interfaces as Tasks 4–5; adds: car colour choices affect player car + saved colour; Esc/P pause overlay (loop halts, timer excludes paused time via stats `pause()/resume()` offsets — implement by shifting the stats start timestamp); mute toggle persisted; sentence category label shown in lobby; finish confetti/flame burst on results.

- [ ] **Step 1: Add polish features**

Car colours (6 swatches in lobby), pause/resume, restart mid-race (confirm), mute button, best-WPM badge on lobby, small-screen CSS (stack HUD, canvas min-height).

- [ ] **Step 2: Playtest checklist**

Resize mid-race (no stretch), hide tab 10s (no teleport), pause 10s (WPM unchanged), spam Backspace at start (no crash), finish last (correct last-place result), mute persists after reload.

- [ ] **Step 3: Run all tests**

Run: `node --test tests/`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "polish: colours, pause, mute, responsive HUD"
```

---

## Self-Review Notes

- Spec coverage: lobby/countdown/race/results ✓ (T1/T4/T5), free-typing with highlights ✓ (T2 + T5 HUD), mistake slowdown ✓ (T3), streak turbo ✓ (T3/T4), bots/difficulty ✓ (T5), local stats ✓ (T5), sounds ✓ (T5/T6), polish/milestone 3 ✓ (T6), v2 hook: race state is `{progress, speed, finished}` per racer in `main.js`/`bots.js` shape — noted in Architecture, no v2 code now.
- Review Focus items mapped: #1→T2, #2→T3, #3→T2, #4→T5, #5→T3 (dt clamp) + T4/T6 checks.
- All cross-task names consistent: `pickText`, `createRaceStats/snapshot/charState`, `createCar/stepCar`, `BOT_FIELDS/createBot`, `createRenderer/draw`.
