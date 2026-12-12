import { pickText } from './texts.js';
import { createRaceStats } from './stats.js';
import { createCar, stepCar, triggerNos } from './physics.js';
import { createBot, BOT_FIELDS, BOT_NAMES } from './bots.js';
import { createRenderer, CAR_MODELS } from './render3d.js';
import { loadStats, saveResult, loadModel, saveModel, levelFor, loadTrail, saveTrail, TRAILS, dailyChallenges, recordDaily } from './storage.js';
import { sfx, isMuted, setMuted, engineStart, engineSet, engineStop, engineRev } from './audio.js';
import { connectOnline, sendOnline, closeOnline } from './online.js';

const $ = id => document.getElementById(id);
function modelById(id) { return CAR_MODELS.find(m => m.id === id) || CAR_MODELS[0]; }
let playerModel = modelById(loadModel(CAR_MODELS[0].id));
// your display colour follows your model's paint
let playerColour = playerModel.color;
// earnable trail (locked ones need points)
let playerTrail = (() => {
  const id = loadTrail('none');
  const t = TRAILS.find(x => x.id === id) || TRAILS[0];
  const pts = loadStats().points || 0;
  return pts >= t.need ? t.id : 'none';
})();

let race = null, currentRace = null; // {stats, car, bots:[{bot,name,color,state}], text, finishedOrder, startAt, raf, lastTs, mistakeNow, wasBoosting}
let renderer = null;

// ---------- lobby: car model picker ----------
function modelSVG(m) {
  // Distinct side silhouettes per model, mirroring the 3D shapes:
  // gt = fastback coupe, muscle = boxy + scoop, sport = low wedge + wing, roadster = open-top.
  const glass = '#10151c', tyre = '#0b0b0d', hub = '#c9d2dc';
  const wheels = `<circle cx="15" cy="20.5" r="3.4" fill="${tyre}"/><circle cx="15" cy="20.5" r="1.5" fill="${hub}"/><circle cx="45" cy="20.5" r="3.4" fill="${tyre}"/><circle cx="45" cy="20.5" r="1.5" fill="${hub}"/>`;
  let body;
  if (m.kind === 'muscle') {
    body = `<path d="M3 19 L4 10 L14 9 L20 3.6 L40 3.6 L45 9 L56 10 L57 19 L57 20.5 L3 20.5 Z" fill="${m.color}"/>`
      + `<path d="M21.5 4.6 L39 4.6 L43.5 9 L21.5 9 Z" fill="${glass}"/>`
      + `<rect x="24" y="6.4" width="9" height="2.6" rx="0.6" fill="${glass}"/>` // shaker scoop
      + `<rect x="52" y="7.6" width="5" height="1.8" rx="0.8" fill="${m.accent}"/>`;
  } else if (m.kind === 'sport') {
    body = `<path d="M2 19 L10 12.5 L24 10.5 L30 5.8 L38 6.2 L46 10 L56 12.5 L58 19 L58 20.5 L2 20.5 Z" fill="${m.color}"/>`
      + `<path d="M29.5 7 L37 7.4 L43 10.4 L29.5 10.4 Z" fill="${glass}"/>`
      + `<rect x="1" y="9.5" width="7" height="2" rx="0.8" fill="${m.accent}"/>` // tall rear wing (front of profile)
      + `<rect x="3.5" y="11.2" width="2" height="3.4" fill="${glass}"/>`;
  } else if (m.kind === 'roadster') {
    body = `<path d="M3 19 L6 13.5 L16 11.5 L22 9.8 L40 10.5 L50 12.5 L57 16 L57 20.5 L3 20.5 Z" fill="${m.color}"/>`
      + `<path d="M24 10.6 L30 8.2 L33.5 10.2 L33.5 11.2 L24 11.4 Z" fill="${glass}"/>` // raked windscreen
      + `<path d="M36 10.4 Q39 8.6 42 10.2 L45 10.6 L36 11.2 Z" fill="${glass}"/>`; // seatbacks
  } else { // gt fastback
    body = `<path d="M3 18 L8 11 L22 9.4 L29 4.2 L40 4.6 L48 9.6 L55 11.5 L57 17 L57 20.5 L3 20.5 Z" fill="${m.color}"/>`
      + `<path d="M30 5.4 L39.5 5.8 L45.5 9.6 L30 9.6 Z" fill="${glass}"/>`
      + `<rect x="51" y="8.6" width="6" height="2" rx="1" fill="${m.accent}"/>`; // ducktail
  }
  return `<svg viewBox="0 0 60 26" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}${wheels}</svg>`;
}
function buildModels() {
  const wrap = $('model-picker'); if (!wrap) return; wrap.innerHTML = '';
  for (const m of CAR_MODELS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'model-card' + (m.id === playerModel.id ? ' selected' : '');
    b.setAttribute('aria-label', `Car model ${m.name}`);
    b.innerHTML = modelSVG(m) + `<span class="model-name">${m.name}</span>`;
    b.onclick = () => {
      playerModel = m; playerColour = m.color; saveModel(m.id); buildModels();
      // menu demo swaps to the chosen model immediately
      if (demo && renderer) renderer.draw({ cars: demoCars() });
    };
    wrap.appendChild(b);
  }
}
function buildTrails() {
  const wrap = $('trail-picker'); if (!wrap) return; wrap.innerHTML = '';
  const pts = loadStats().points || 0;
  for (const t of TRAILS) {
    const locked = pts < t.need;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'trail-card' + (t.id === playerTrail ? ' selected' : '') + (locked ? ' locked' : '');
    b.style.color = t.color;
    b.setAttribute('aria-label', locked ? `${t.name} trail, unlocks at ${t.need} points` : `${t.name} trail`);
    b.innerHTML = `● ${t.name}` + (locked ? `<span class="need">🔒 ${t.need} pts</span>` : '');
    b.onclick = () => {
      if (locked) return;
      playerTrail = t.id; saveTrail(t.id); buildTrails();
      if (demo && renderer) renderer.draw({ cars: demoCars() });
    };
    wrap.appendChild(b);
  }
  const note = $('trail-points-note');
  if (note) note.textContent = `(${pts.toLocaleString()} pts)`;
}
function showDaily() {
  const list = $('daily-list'); if (!list) return;
  const d = dailyChallenges();
  list.innerHTML = d.items.map(it =>
    `<li class="${it.done ? 'done' : ''}"><span>${it.done ? '✅' : '🎯'} ${it.label} <span class="d-prog">(${it.prog}/${it.goal})</span></span><span class="d-reward">+${it.reward} pts</span></li>`).join('');
}
function showLifetime() {
  const s = loadStats();
  $('lifetime-stats').textContent = s.races
    ? `Races: ${s.races} · Wins: ${s.wins} · Best WPM: ${s.bestWpm} · ${(s.points || 0).toLocaleString()} pts`
    : 'No races yet — your stats will show up here.';
  const lv = levelFor(s.points || 0);
  const bar = $('level-bar');
  if (bar) {
    bar.classList.toggle('hidden', !s.races);
    $('level-label').textContent = `LEVEL ${lv.level}`;
    $('level-fill').style.width = `${lv.pct}%`;
    $('level-pts').textContent = `${lv.into} / ${lv.span} pts`;
  }
  const tl = $('titles-line');
  if (tl) tl.textContent = s.titles?.length ? `🏅 ${s.titles.join(' · ')}` : '';
}
function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

// ---------- ambient demo (menu background: nobody types, physics/bots drive) ----------
let demo = null; // {car, bots, textLen, raf, lastTs}
function demoCars() {
  return [{ ...demo.car, color: playerColour, model: playerModel, trail: playerTrail, name: 'You', wpm: 55, isPlayer: true },
    ...demo.bots.map(b => ({
      x: b.state?.progress ?? 0, speed: b.state?.speed ?? 0,
      boosting: b.state?.boosting ?? false, stutterMs: b.state?.stutterMs ?? 0,
      color: b.color, model: b.model, trail: b.trail, name: b.name, wpm: b.wpm, isPlayer: false,
    }))];
}
function startDemo() {
  if (demo || (race && !race.over)) return;
  const textLen = 240;
  demo = {
    car: createCar(), textLen,
    bots: BOT_FIELDS.normal.map((wpm, i) => {
      const model = pickRandom(CAR_MODELS); // bots pick a random model each race/demo
      const trail = pickRandom(TRAILS.filter(t => t.id !== 'none')).id; // bots show random trails
      return { bot: createBot(wpm), name: BOT_NAMES[i], color: model.color, model, trail, wpm, state: null };
    }),
    raf: 0, lastTs: 0,
  };
  demo.bots.forEach(b => { b.state = b.bot.update(16, textLen); });
  const loopDemo = (ts) => {
    if (!demo) return;
    const dt = Math.min(100, ts - (demo.lastTs || ts)); demo.lastTs = ts;
    // steady ~55 WPM "ghost driver"
    // no `progress` here: the menu demo free-drives (no text is being typed)
    stepCar(demo.car, dt, { rollingWpm: 55, accuracy: 0.97, streak: 8, textLength: textLen });
    demo.bots.forEach(b => { b.state = b.bot.update(dt, textLen); });
    renderer?.draw({ cars: demoCars() });
    const done = demo.car.x >= 0.995 && demo.bots.every(b => b.state.progress >= 0.995);
    if (done) { // loop the demo: reset everyone to the start line
      demo.car = createCar();
      demo.bots.forEach(b => { b.bot = createBot(b.wpm); b.state = b.bot.update(16, textLen); });
    }
    demo.raf = requestAnimationFrame(loopDemo);
  };
  renderer?.draw({ cars: demoCars() });
  demo.raf = requestAnimationFrame(loopDemo);
}
function stopDemo() {
  if (!demo) return;
  cancelAnimationFrame(demo.raf);
  demo = null;
}

// renderer created once (full-page background), reused for demo + races
function ensureRenderer() {
  try {
    if (!renderer) renderer = createRenderer($('track'));
    $('gl-loading')?.remove();
    return true;
  } catch (err) {
    console.error('3D renderer failed to start:', err);
    const gl = $('gl-loading');
    if (gl) gl.textContent = '3D graphics could not start on this device — try a desktop browser with WebGL enabled.';
    return false;
  }
}
function startDemoSilent() { try { startDemo(); } catch {} }

// ---------- race setup ----------
function startRace() {
  stopDemo();
  const difficulty = pickRandom(Object.keys(BOT_FIELDS)); // random bots every race
  const length = 'medium';                                  // always medium length
  const text = pickText(length);
  const stats = createRaceStats(text);
  const car = createCar();
  const bots = BOT_FIELDS[difficulty].map((wpm, i) => {
    const model = pickRandom(CAR_MODELS); // each bot randomly picks a model
    const trail = pickRandom(TRAILS.filter(t => t.id !== 'none')).id;
    return { bot: createBot(wpm), name: BOT_NAMES[i], color: model.color, model, trail, wpm, state: null, finishAt: null };
  });
  // Rare boss racer (~1 in 8 races): replaces the fastest bot; beat him for +500 bonus pts.
  if (Math.random() < 0.125 && bots.length) {
    const boss = bots[bots.length - 1];
    const bossWpm = Math.max(65, Math.round((loadStats().bestWpm || 50) * 1.1) + 10);
    const model = pickRandom(CAR_MODELS);
    boss.bot = createBot(bossWpm);
    boss.name = '👑 Wampus Rex'; boss.wpm = bossWpm;
    boss.isBoss = true; boss.color = model.color; boss.model = model;
    boss.trail = pickRandom(TRAILS.filter(t => t.id !== 'none')).id;
  }
  race = { stats, car, bots, text, difficulty, length, finishedOrder: [], raf: 0, lastTs: 0, mistakeNow: false, wasBoosting: false, over: false, paused: false };
  currentRace = race;

  buildTrails(); // trail locks may have changed after last race
  $('lobby').classList.add('hidden'); $('results').classList.add('hidden'); $('race').classList.remove('hidden');
  $('paused-veil').classList.add('hidden'); $('pause-btn').textContent = 'Pause';
  renderTargetText();
  buildMinimap(); updateMinimap(race.stats.snapshot(), null);
  if (!ensureRenderer()) return;
  renderer.resize();
  renderer.draw({ cars: runningCars() });
  countdown(() => {
    if (!race || race !== currentRace) return; // quit/replaced during countdown
    race.lastTs = performance.now(); race.raf = requestAnimationFrame(loop);
  });
}

function runningCars(botStates) {
  const snap = race.stats.snapshot();
  const me = { ...race.car, color: playerColour, model: playerModel, trail: playerTrail, name: 'You', wpm: Math.round(snap.wpm), isPlayer: true };
  const botCars = race.bots.map((b, i) => ({
    x: (botStates?.[i]?.progress ?? b.state?.progress ?? 0),
    speed: botStates?.[i]?.speed ?? b.state?.speed ?? 0,
    boosting: botStates?.[i]?.boosting ?? b.state?.boosting ?? false,
    stutterMs: botStates?.[i]?.stutterMs ?? b.state?.stutterMs ?? 0,
    color: b.color, model: b.model, trail: b.trail, name: b.name, wpm: b.wpm, isPlayer: false,
  }));
  return [me, ...botCars];
}

function countdown(done) {
  const el = $('countdown'); el.classList.remove('hidden');
  engineStart();           // idle hum during countdown
  let n = 3;
  const tick = () => {
    if (!race) return;     // quit during countdown: stay silent (guarded again in done)
    if (n > 0) { el.textContent = String(n); sfx.count(n); n--; setTimeout(tick, 750); }
    else { el.textContent = 'GO!'; sfx.go(); el.style.color = '#3fb950'; setTimeout(() => { el.classList.add('hidden'); el.style.color = ''; done(); }, 450); }
  };
  tick();
}

// ---------- minimap: single slim strip, one track line, mini cars ----------
function miniCarSVG(color) {
  return `<svg viewBox="0 0 24 13" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`
    + `<path d="M1 9 L3 5.5 L7 5 L9.5 2.5 L14.5 2.5 L17.5 5 L21 5.8 L23 8 L23 10 L1 10 Z" fill="${color}"/>`
    + `<path d="M10 3.4 L14 3.4 L16 5.2 L10 5.2 Z" fill="#10151c"/>`
    + `<circle cx="6" cy="10.5" r="2" fill="#0b0b0d"/><circle cx="18" cy="10.5" r="2" fill="#0b0b0d"/>`
    + `<circle cx="6" cy="10.5" r="0.9" fill="#c9d2dc"/><circle cx="18" cy="10.5" r="0.9" fill="#c9d2dc"/></svg>`;
}
function buildMinimap() {
  const map = $('minimap'); map.innerHTML = '';
  const rows = [
    { name: 'You', color: playerColour, me: true },
    ...race.bots.map(b => ({ name: b.name, color: b.color, me: false })),
  ];
  const dist = document.createElement('span');
  dist.className = 'mm-dist'; dist.id = 'minimap-distance'; dist.textContent = '—';
  map.appendChild(dist);
  rows.forEach((r, i) => {
    const car = document.createElement('span');
    car.className = 'mm-car' + (r.me ? ' me' : '');
    car.dataset.name = r.name;
    car.title = r.name;
    // no vertical stagger: every car sits exactly on the track line
    car.style.left = '34px';
    car.innerHTML = miniCarSVG(r.color);
    map.appendChild(car);
  });
  const fin = document.createElement('span');
  fin.className = 'mm-finish'; fin.textContent = '🏁';
  map.appendChild(fin);
}
function updateMinimap(snap, botStates) {
  const map = $('minimap'); if (!map || !race) return;
  const set = (name, prog) => {
    const car = map.querySelector(`.mm-car[data-name="${name}"]`);
    if (car) car.style.left = `calc(34px + (100% - 60px) * ${Math.max(0, Math.min(1, prog))})`;
  };
  set('You', snap.progress);
  race.bots.forEach((b, i) => set(b.name, race.online
    ? (onlineProgress[b.pid] ?? b.state?.progress ?? 0)
    : (botStates?.[i]?.progress ?? b.state?.progress ?? 0)));
  const dist = $('minimap-distance');
  if (dist) {
    const remain = Math.max(0, Math.round((1 - snap.progress) * 1000));
    dist.textContent = snap.progress >= 1 ? '🏁' : `${remain}m`;
  }
}

// ---------- speed lines overlay (radial streaks, scaled by speed) ----------
let slCtx = null, slStreaks = [];
function drawSpeedLines(strength, hot) {
  const cv = $('speedlines'); if (!cv) return;
  try { drawSpeedLinesInner(cv, strength, hot); } catch { cv.classList.add('hidden'); }
}
function drawSpeedLinesInner(cv, strength, hot) {
  const show = strength > 0.35 || hot;
  if (!show) { cv.classList.add('hidden'); return; }
  if (cv.width !== cv.clientWidth || cv.height !== cv.clientHeight) {
    cv.width = cv.clientWidth || window.innerWidth || 960; cv.height = cv.clientHeight || window.innerHeight || 600;
    slCtx = cv.getContext('2d');
    slStreaks = Array.from({ length: 36 }, () => ({ a: Math.random() * Math.PI * 2, r0: 0.35 + Math.random() * 0.3, len: 0.15 + Math.random() * 0.25, sp: 0.6 + Math.random() * 1.4 }));
  }
  cv.classList.remove('hidden');
  const ctx = slCtx, W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, maxR = Math.hypot(W, H) / 2;
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = hot ? 'rgba(140,200,255,0.5)' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  const alpha = Math.max(0, Math.min(1, (strength - 0.3) * 1.6)) * (hot ? 1.4 : 1);
  ctx.globalAlpha = alpha;
  for (const s of slStreaks) {
    s.r0 += s.sp * 0.016 * (0.5 + strength);
    if (s.r0 > 1.25) { s.r0 = 0.3 + Math.random() * 0.2; s.a = Math.random() * Math.PI * 2; }
    const r1 = s.r0 * maxR, r2 = (s.r0 + s.len * (0.4 + strength)) * maxR;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1);
    ctx.lineTo(cx + Math.cos(s.a) * r2, cy + Math.sin(s.a) * r2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------- finish confetti ----------
let confettiRaf = 0;
function launchConfetti(big) {
  const cv = $('confetti'); if (!cv) return;
  try {
    cv.width = window.innerWidth || 960; cv.height = window.innerHeight || 600;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    cv.classList.remove('hidden');
    const colors = ['#58a6ff', '#f778ba', '#e3b341', '#3fb950', '#ff7b72', '#bc8cff'];
    const N = big ? 220 : 110;
    const pieces = Array.from({ length: N }, () => ({
      x: cv.width / 2 + (Math.random() - 0.5) * cv.width * 0.7,
      y: -20 - Math.random() * cv.height * 0.4,
      w: 6 + Math.random() * 8, h: 8 + Math.random() * 10,
      vy: 2 + Math.random() * 4, vx: (Math.random() - 0.5) * 2,
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.2,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));
    const start = performance.now();
    const tickConf = (now) => {
      try { tickConfInner(now); } catch { cancelAnimationFrame(confettiRaf); cv.classList.add('hidden'); }
    };
    const tickConfInner = (now) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, cv.width, cv.height);
      let alive = false;
      for (const p of pieces) {
        p.y += p.vy; p.x += p.vx + Math.sin(t * 2 + p.rot) * 0.6; p.rot += p.vr;
        if (p.y < cv.height + 30) alive = true;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (alive && t < 4.5) confettiRaf = requestAnimationFrame(tickConf);
      else { ctx.clearRect(0, 0, cv.width, cv.height); cv.classList.add('hidden'); }
    };
    cancelAnimationFrame(confettiRaf);
    confettiRaf = requestAnimationFrame(tickConf);
  } catch { cv.classList.add('hidden'); }
}

// ---------- main loop ----------
function loop(ts) {
  if (!race || race.over) return;
  if (race.paused) { engineSet(0, false); race.lastTs = ts; race.raf = requestAnimationFrame(loop); return; }
  const dt = Math.min(100, ts - (race.lastTs || ts));
  race.lastTs = ts;

  const snap = race.stats.snapshot();
  stepCar(race.car, dt, {
    rollingWpm: snap.rollingWpm, accuracy: snap.accuracy, streak: snap.streak,
    mistakeThisFrame: race.mistakeNow, textLength: race.text.length, progress: snap.progress,
  });
  race.mistakeNow = false;
  if (race.car.boosting && !race.wasBoosting) sfx.boost();
  race.wasBoosting = race.car.boosting;
  // engine pitch follows speed (fraction -> 0..1 against a fast reference)
  engineSet(Math.min(1, race.car.speed * race.text.length / 9), race.car.boosting);
  $('nos-glow')?.classList.toggle('on', !!race.car.nosActive);
  drawSpeedLines(Math.min(1, race.car.speed * race.text.length / 9), race.car.boosting || race.car.nosActive);
  if (race.paused) engineSet(0, false);

  let botStates;
  if (race.online) {
    // Opponents are driven by the server: progress arrives via WS messages.
    botStates = race.bots.map(b => {
      const prog = onlineProgress[b.pid] ?? b.state?.progress ?? 0;
      const prev = b.state?.progress ?? 0;
      const speed = dt > 0 ? Math.max(0, (prog - prev) / (dt / 1000)) : 0;
      b.state = { progress: prog, speed, boosting: false, stutterMs: 0, finished: prog >= 1 };
      if (prog >= 1 && b.finishAt === null) { b.finishAt = performance.now(); race.finishedOrder.push(b.name); }
      return b.state;
    });
    // report our validated-by-server progress back (throttled to changes)
    if (Math.abs(snap.progress - (race.lastSentProgress ?? -1)) > 0.002) {
      race.lastSentProgress = snap.progress;
      sendOnline({ t: 'progress', progress: snap.progress });
    }
  } else {
    botStates = race.bots.map(b => {
      b.state = b.bot.update(dt, race.text.length);
      if (b.state.finished && b.finishAt === null) { b.finishAt = performance.now(); race.finishedOrder.push(b.name); }
      return b.state;
    });
  }

  if (snap.finished && !race.finishedOrder.includes('You')) {
    race.finishedOrder.push('You'); race.car.finishAt = performance.now();
  }

  // HUD + text highlight
  // Live position: your place out of everyone, ranked by distance covered
  // (progress; finished bots count as ahead).
  const progresses = [snap.progress, ...(race.online
    ? race.bots.map(b => onlineProgress[b.pid] ?? b.state?.progress ?? 0)
    : botStates.map(b => b.progress))];
  const myPlace = 1 + progresses.filter((p, i) => i > 0 && p > snap.progress).length;
  const ord = ['1st', '2nd', '3rd', '4th', '5th'][myPlace - 1] || `${myPlace}th`;
  const posEl = $('hud-pos');
  if (posEl) {
    posEl.textContent = `${ord} / ${progresses.length}`;
    posEl.parentElement.classList.toggle('pos-first', myPlace === 1);
    posEl.parentElement.classList.toggle('pos-last', myPlace === progresses.length && myPlace > 1);
  }
  { const n = $('hud-nos'); if (n) { n.textContent = snap.nosUsed ? 'USED' : 'READY'; $('hud-nos-wrap').classList.toggle('ready', !snap.nosUsed); $('hud-nos-wrap').classList.toggle('used', snap.nosUsed); } }
  $('hud-wpm').textContent = Math.round(snap.wpm);
  $('hud-acc').textContent = `${Math.round(snap.accuracy * 100)}%`;
  $('hud-streak').textContent = snap.streak;
  $('hud-boost').classList.toggle('hidden', !race.car.boosting);
  renderTargetText();
  updateMinimap(snap, botStates);

  renderer.draw({ cars: runningCars(botStates) });

  // The race ends ONLY when the player has typed the whole text correctly —
  // bots finishing first no longer ends your race; you finish when done.
  // Online: tell the server, then wait for its authoritative results.
  if (snap.finished) {
    if (race.online) {
      sendOnline({ t: 'finish' });
      // keep rendering behind the scenes until results arrive (or timeout)
      if (!race._finishSentAt) race._finishSentAt = performance.now();
      if (performance.now() - race._finishSentAt > 8000) { finishOnlineTimeout(snap); return; }
    } else {
      finishRace(snap, botStates); return;
    }
  }
  race.raf = requestAnimationFrame(loop);
}

function finishRace(snap, botStates) {
  race.over = true; cancelAnimationFrame(race.raf);
  engineStop();
  sfx.finish();
  startDemoSilent(); // background demo resumes behind results
  const entries = [
    { name: 'You', me: true, finishAt: race.car.finishAt ?? null, progress: snap.progress },
    ...race.bots.map((b, i) => ({ name: b.name, me: false, finishAt: b.finishAt, progress: botStates[i].progress })),
  ].sort((a, b) => {
    if (a.finishAt && b.finishAt) return a.finishAt - b.finishAt;
    if (a.finishAt) return -1; if (b.finishAt) return 1;
    return b.progress - a.progress;
  });
  const myPlace = entries.findIndex(e => e.me) + 1;
  const stats = saveResult({ wpm: snap.wpm, won: myPlace === 1, accuracy: snap.accuracy, place: myPlace, total: entries.length });
  // Boss bonus: finish ahead of the boss bot
  const bossEntry = entries.find(e => e.name.includes('Wampus Rex'));
  let bossBonus = 0;
  if (bossEntry) {
    const myIdx = entries.indexOf(entries.find(e => e.me));
    if (myIdx < entries.indexOf(bossEntry)) {
      bossBonus = 500;
      const s2 = loadStats(); s2.points = (s2.points || 0) + bossBonus;
      try { localStorage.setItem('typeracer.stats.v1', JSON.stringify(s2)); } catch {}
    }
  }
  const daily = recordDaily({ wpm: snap.wpm, won: myPlace === 1, accuracy: snap.accuracy, nosUsed: snap.nosUsed, bestStreak: snap.bestStreak });

  $('result-title').textContent = myPlace === 1 ? '🏆 You win!' : `You finished ${['1st', '2nd', '3rd', '4th'][myPlace - 1]}`;
  $('podium').innerHTML = entries.map((e, i) =>
    `<li class="${e.me ? 'me' : ''}">${i + 1}. ${e.name}${e.me ? ' (you)' : ''} — ${Math.round(e.progress * 100)}%${e.finishAt ? '' : ' (racing…)'}</li>`).join('');
  $('my-stats').innerHTML = [
    [Math.round(snap.wpm), 'WPM'], [`${Math.round(snap.accuracy * 100)}%`, 'Accuracy'],
    [snap.mistakes, 'Mistakes'], [snap.bestStreak, 'Best streak'],
    [`${(snap.elapsedMs / 1000).toFixed(1)}s`, 'Time'], [`+${stats.lastPoints || 0}`, 'Points earned'],
    ...(bossBonus ? [[`+${bossBonus}`, '👑 Boss bonus!']] : []),
    ...(daily.bonus ? [[`+${daily.bonus}`, 'Daily challenges']] : []),
  ].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('')
    + (stats.newTitles?.length ? `<div class="stat new-title"><b>🏅 ${stats.newTitles.join(', ')}</b><span>New title${stats.newTitles.length > 1 ? 's' : ''} earned!</span></div>` : '')
    + (snap.wpm >= stats.bestWpm && snap.wpm > 0 ? `<div class="stat"><b>New best!</b><span>${stats.bestWpm} WPM</span></div>` : '');

  $('race').classList.add('hidden'); $('results').classList.remove('hidden');
  launchConfetti(myPlace === 1);
  showLifetime(); showDaily();
}

// ---------- typing ----------
function renderTargetText() {
  const el = $('target-text');
  const snap = race.stats.snapshot();
  let html = '';
  let i = 0;
  while (i < race.text.length) {
    if (race.text[i] === ' ') {
      const st = race.stats.charState(i);
      const cls = st === 'correct' ? 'correct' : st === 'wrong' ? 'wrong' : st === 'skipped' ? 'skipped' : '';
      const cur = i === snap.index ? ' current' : '';
      html += `<span class="ch chsp ${cls}${cur}"> </span>`;
      i++;
      continue;
    }
    // whole word in one nowrap span: lines may only break between words
    html += '<span class="word">';
    while (i < race.text.length && race.text[i] !== ' ') {
      const st = race.stats.charState(i);
      const cls = st === 'correct' ? 'correct' : st === 'wrong' ? 'wrong' : st === 'skipped' ? 'skipped' : '';
      const cur = i === snap.index ? ' current' : '';
      html += `<span class="ch ${cls}${cur}">${race.text[i]}</span>`;
      i++;
    }
    html += '</span>';
  }
  el.innerHTML = html;
}

window.addEventListener('keydown', e => {
  if (!race || race.over) return;
  if (race.paused && e.key !== 'Escape') return;
  if ($('countdown').classList.contains('hidden') === false) return; // locked during countdown
  if (e.key === 'Backspace') {
    e.preventDefault();
    race.stats.backspace(); renderTargetText(); return;
  }
  if (e.key === 'Escape') { togglePause(); return; }
  if (e.key === 'Enter') {
    e.preventDefault();
    if (race.stats.useNos()) { triggerNos(race.car); sfx.nos(); renderTargetText(); }
    return;
  }
  if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
  const res = race.stats.typeChar(e.key);
  if (res.correct) sfx.keyOk();
  else { race.mistakeNow = true; sfx.keyBad(); }
  renderTargetText();
});

function togglePause() {
  if (!race || race.over) return;
  race.paused = !race.paused;
  if (race.paused) race.stats.pause(); else race.stats.resume();
  $('paused-veil').classList.toggle('hidden', !race.paused);
  $('pause-btn').textContent = race.paused ? 'Resume' : 'Pause';
}

function quitRace() {
  engineStop();
  if (race) { race.over = true; cancelAnimationFrame(race.raf); }
  race = null; currentRace = null;
  $('countdown').classList.add('hidden'); $('paused-veil').classList.add('hidden');
  $('nos-glow')?.classList.remove('on'); $('speedlines')?.classList.add('hidden');
  $('race').classList.add('hidden'); $('lobby').classList.remove('hidden');
  showLifetime();
  startDemo();
}

// ---------- buttons ----------
$('play-btn').onclick = startRace;
$('again-btn').onclick = startRace;
$('change-btn').onclick = () => { stopDemo(); $('results').classList.add('hidden'); $('lobby').classList.remove('hidden'); showLifetime(); startDemo(); };
$('quit-btn').onclick = quitRace;
$('pause-btn').onclick = togglePause;
$('mute-btn').onclick = () => { setMuted(!isMuted()); $('mute-btn').textContent = isMuted() ? '🔇' : '🔊'; };
$('mute-btn').textContent = isMuted() ? '🔇' : '🔊';
window.addEventListener('resize', () => renderer?.resize());
document.addEventListener('visibilitychange', () => {
  // Hidden tab: auto-pause so elapsed/WPM doesn't punish the player (Review Focus #5).
  const countdownActive = !$('countdown').classList.contains('hidden');
  if (document.hidden && race && !race.over && !race.paused && !countdownActive) togglePause();
});

// ---------- online lobby ----------
let onlineState = 'offline'; // offline | connecting | waiting | racing
let myPlayerId = null;
let onlineRoster = []; // [{id,name,modelId,trail,isBot,wpm}]
let onlineProgress = {}; // id -> progress
const MODEL_BY_ID = id => CAR_MODELS.find(m => m.id === id) || CAR_MODELS[0];

function setOnlineStatus(text, live) {
  const el = $('online-status');
  if (el) { el.textContent = text; el.classList.toggle('live', !!live); }
  const btn = $('online-btn');
  if (btn) {
    const ready = onlineState === 'waiting';
    btn.textContent = ready ? '▶ Start online race' : '🌐 Race online';
    btn.classList.toggle('ready', ready);
  }
}
function onlineMessage(text, bad) {
  const el = $('online-msg');
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('hidden', !text);
  el.classList.toggle('bad', !!bad);
}

// Connects ONLY the socket (with a status probe) — no race is joined until
// the player presses "Race online". Previously this auto-connected on page
// load and sent 'hello' immediately, so the server auto-started a race ~4s
// after opening the page with no click at all.
function connectLobbyWs() {
  onlineState = 'connecting';
  setOnlineStatus('connecting…', false);
  connectOnline({
    onopen: () => {
      onlineState = 'waiting';
      setOnlineStatus('connected — press ▶ Start online race when ready', true);
    },
    onclose: () => {
      if (onlineState !== 'racing') { onlineState = 'offline'; setOnlineStatus('offline (server unreachable)', false); }
    },
    onMessage: handleOnlineMessage,
  });
}

function handleOnlineMessage(msg) {
  if (msg.t === 'online') {
    if (onlineState !== 'racing') setOnlineStatus(`${msg.count} online — ready when you are`, true);
    return;
  }
  if (msg.t === 'welcome') { myPlayerId = msg.playerId; return; }
  if (msg.t === 'roster') {
    onlineRoster = msg.players || [];
    if (onlineState === 'waiting') {
      onlineMessage(`Waiting for players… ${onlineRoster.filter(p => !p.isBot).length}/${4} joined (bots fill in shortly)`);
    }
    return;
  }
  if (msg.t === 'countdown') {
    onlineMessage('');
    startOnlineRace(msg.text, msg.roster);
    return;
  }
  if (msg.t === 'progress') {
    for (const r of msg.rows || []) onlineProgress[r.id] = r.progress;
    return;
  }
  if (msg.t === 'results') {
    finishOnlineRace(msg.entries);
    return;
  }
  if (msg.t === 'reset') {
    onlineMessage('A player left — waiting for replacements…');
    if (race && race.online) quitRace();
    return;
  }
}

function startOnlineRace(text, roster) {
  stopDemo();
  onlineState = 'racing';
  onlineProgress = {};
  const stats = createRaceStats(text);
  const car = createCar();
  const others = (roster || onlineRoster).filter(p => p.id !== myPlayerId);
  race = {
    stats, car, text, online: true, roster: others,
    bots: others.map(p => ({
      name: p.name, color: MODEL_BY_ID(p.modelId).color, model: MODEL_BY_ID(p.modelId),
      trail: p.trail, wpm: p.wpm || 0, isBot: !!p.isBot, pid: p.id,
      // local mirror for renderer/minimap shape compat (progress comes from server)
      state: { progress: 0, speed: 0, boosting: false, stutterMs: 0 }, finishAt: null,
    })),
    finishedOrder: [], raf: 0, lastTs: 0, mistakeNow: false, wasBoosting: false, over: false, paused: false,
    lastSentProgress: -1,
  };
  currentRace = race;
  $('lobby').classList.add('hidden'); $('results').classList.add('hidden'); $('race').classList.remove('hidden');
  $('paused-veil').classList.add('hidden'); $('pause-btn').textContent = 'Pause';
  renderTargetText();
  buildMinimapOnline();
  if (!ensureRenderer()) return;
  renderer.resize();
  renderer.draw({ cars: runningCars(null) });
  countdown(() => {
    if (!race || race !== currentRace) return;
    race.lastTs = performance.now(); race.raf = requestAnimationFrame(loop);
  });
}

function buildMinimapOnline() {
  // reuse minimap: our name is "You", others by name
  const map = $('minimap'); if (!map || !race) return;
  map.innerHTML = '';
  const rows = [{ name: 'You', color: playerColour, me: true },
    ...race.bots.map(b => ({ name: b.name, color: b.color, me: false }))];
  const dist = document.createElement('span');
  dist.className = 'mm-dist'; dist.id = 'minimap-distance'; dist.textContent = '—';
  map.appendChild(dist);
  rows.forEach(r => {
    const car = document.createElement('span');
    car.className = 'mm-car' + (r.me ? ' me' : '');
    car.dataset.name = r.name; car.title = r.name;
    car.style.left = '34px'; car.innerHTML = miniCarSVG(r.color);
    map.appendChild(car);
  });
  const fin = document.createElement('span');
  fin.className = 'mm-finish'; fin.textContent = '🏁';
  map.appendChild(fin);
}

function finishOnlineTimeout(snap) {
  // Server didn't confirm in time — fall back to local results so the player isn't stuck.
  race.over = true; cancelAnimationFrame(race.raf); engineStop(); sfx.finish();
  const bots = race.bots.map(b => ({ name: b.name, progress: b.state?.progress ?? 0, finishAt: b.finishAt }));
  const entries = [{ name: 'You', me: true, finishAt: performance.now(), progress: snap.progress }, ...bots]
    .sort((a, b) => (a.finishAt && b.finishAt ? a.finishAt - b.finishAt : a.finishAt ? -1 : b.finishAt ? 1 : b.progress - a.progress));
  const myPlace = entries.findIndex(e => e.me) + 1;
  const stats = saveResult({ wpm: snap.wpm, won: myPlace === 1, accuracy: snap.accuracy, place: myPlace, total: entries.length });
  $('result-title').textContent = myPlace === 1 ? '🏆 You win!' : `You finished ${['1st', '2nd', '3rd', '4th'][myPlace - 1] || myPlace + 'th'}`;
  $('podium').innerHTML = entries.map((e, i) => `<li class="${e.me ? 'me' : ''}">${i + 1}. ${e.name}${e.me ? ' (you)' : ''} — ${Math.round(e.progress * 100)}%</li>`).join('');
  $('my-stats').innerHTML = [[Math.round(snap.wpm), 'WPM'], [`+${stats.lastPoints || 0}`, 'Points earned']].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
  $('race').classList.add('hidden'); $('results').classList.remove('hidden');
  launchConfetti(myPlace === 1);
  onlineState = 'waiting'; showLifetime(); showDaily(); startDemoSilent(); closeOnline();
}

function finishOnlineRace(entries) {
  if (!race || race.over) return;
  race.over = true;
  cancelAnimationFrame(race.raf);
  engineStop();
  sfx.finish();
  const snap = race.stats.snapshot();
  const mine = entries.findIndex(e => e.id === myPlayerId);
  const myPlace = mine >= 0 ? mine + 1 : entries.length;
  const stats = saveResult({ wpm: snap.wpm, won: myPlace === 1, accuracy: snap.accuracy, place: myPlace, total: entries.length });
  const daily = recordDaily({ wpm: snap.wpm, won: myPlace === 1, accuracy: snap.accuracy, nosUsed: snap.nosUsed, bestStreak: snap.bestStreak });
  $('result-title').textContent = myPlace === 1 ? '🏆 You win!' : `You finished ${['1st', '2nd', '3rd', '4th'][myPlace - 1] || myPlace + 'th'}`;
  $('podium').innerHTML = entries.map((e, i) =>
    `<li class="${e.id === myPlayerId ? 'me' : ''}">${i + 1}. ${e.name}${e.id === myPlayerId ? ' (you)' : ''} — ${Math.round(e.progress * 100)}%${e.finishedAt ? '' : ' (racing…)'}</li>`).join('');
  $('my-stats').innerHTML = [
    [Math.round(snap.wpm), 'WPM'], [`${Math.round(snap.accuracy * 100)}%`, 'Accuracy'],
    [snap.mistakes, 'Mistakes'], [snap.bestStreak, 'Best streak'],
    [`${(snap.elapsedMs / 1000).toFixed(1)}s`, 'Time'], [`+${stats.lastPoints || 0}`, 'Points earned'],
    ...(daily.bonus ? [[`+${daily.bonus}`, 'Daily challenges']] : []),
  ].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
  $('race').classList.add('hidden'); $('results').classList.remove('hidden');
  launchConfetti(myPlace === 1);
  onlineState = 'waiting';
  showLifetime(); showDaily(); buildTrails();
  startDemoSilent();
  closeOnline();
}

$('online-btn').onclick = () => {
  if (onlineState === 'racing') return;
  onlineMessage('');
  if (onlineState === 'offline') {
    connectLobbyWs();
  } else {
    sendOnline({ t: 'hello', name: 'You', modelId: playerModel.id, trail: playerTrail });
    onlineMessage('Looking for a race…');
  }
};

buildModels(); buildTrails(); showLifetime(); showDaily();
// Menu background: live demo race behind the Play button (starts once WebGL is up)
if (ensureRenderer()) { renderer.resize(); startDemo(); }
// Connect to the multiplayer server in the background (fails gracefully offline)
connectLobbyWs();
