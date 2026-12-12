import { loadMuted, saveMuted } from './storage.js';

let ctx = null, muted = loadMuted();

function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur = 0.07, type = 'sine', gain = 0.08, slideTo) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + dur);
  g.gain.setValueAtTime(gain, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g).connect(a.destination);
  o.start(); o.stop(a.currentTime + dur);
}

// ---- continuous engine: layered oscillators + wind noise, follows car speed ----
let engine = null; // {osc, osc2, osc3, gain, filter, windGain, windFilter}
function noiseBuffer(a, seconds = 2) {
  const buf = a.createBuffer(1, a.sampleRate * seconds, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}
function ensureEngine() {
  if (engine || muted) return engine;
  const a = ac(); if (!a) return null;
  const filter = a.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420; filter.Q.value = 2;
  const gain = a.createGain(); gain.gain.value = 0;
  filter.connect(gain).connect(a.destination);

  // exhaust growl: saw (fundamental) + square (sub-octave)
  const osc = a.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 55;
  const osc2 = a.createOscillator(); osc2.type = 'square'; osc2.frequency.value = 28;
  const g2 = a.createGain(); g2.gain.value = 0.5;
  osc.connect(filter); osc2.connect(g2).connect(filter);
  osc.start(); osc2.start();

  // intake whistle: quiet sine a fifth+octave up, for a turbo/te whine
  const osc3 = a.createOscillator(); osc3.type = 'sine'; osc3.frequency.value = 165;
  const g3 = a.createGain(); g3.gain.value = 0.08;
  osc3.connect(g3).connect(filter);
  osc3.start();

  // wind/rush noise: looped buffer through bandpass, gain rises with speed
  const wind = a.createBufferSource(); wind.buffer = noiseBuffer(a, 2); wind.loop = true;
  const windFilter = a.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
  const windGain = a.createGain(); windGain.gain.value = 0;
  wind.connect(windFilter).connect(windGain).connect(a.destination);
  wind.start();

  engine = { osc, osc2, osc3, gain, filter, windGain, windFilter, wind };
  return engine;
}
export function engineStart() {
  if (muted) return;
  const e = ensureEngine(); if (!e) return;
  const a = ac();
  e.gain.gain.cancelScheduledValues(a.currentTime);
  e.gain.gain.setTargetAtTime(0.06, a.currentTime, 0.15);
  e.filter.frequency.setTargetAtTime(420, a.currentTime, 0.2);
  e.windGain.gain.setTargetAtTime(0.004, a.currentTime, 0.3);
}
export function engineSet(speedNorm, boosting) {
  if (!engine) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime;
  const n = Math.max(0, Math.min(1, speedNorm));
  const base = 55 + n * 175 + (boosting ? 50 : 0);
  engine.osc.frequency.setTargetAtTime(base, t, 0.08);
  engine.osc2.frequency.setTargetAtTime(base / 2, t, 0.08);
  engine.osc3.frequency.setTargetAtTime(base * 3, t, 0.1);
  engine.filter.frequency.setTargetAtTime(420 + n * 1600 + (boosting ? 600 : 0), t, 0.1);
  engine.gain.gain.setTargetAtTime(0.05 + n * 0.04 + (boosting ? 0.015 : 0), t, 0.1);
  engine.windGain.gain.setTargetAtTime(0.004 + n * 0.05 + (boosting ? 0.02 : 0), t, 0.15);
  engine.windFilter.frequency.setTargetAtTime(600 + n * 1800, t, 0.2);
}
export function engineStop() {
  if (!engine) return;
  const a = ac(); const e = engine; engine = null;
  if (!a) return;
  e.gain.gain.setTargetAtTime(0, a.currentTime, 0.12);
  e.windGain.gain.setTargetAtTime(0, a.currentTime, 0.12);
  setTimeout(() => { try { e.osc.stop(); e.osc2.stop(); e.osc3.stop(); e.wind.stop(); } catch {} }, 500);
}
export function engineRev(intensity = 1) {
  // countdown rev blip: quick pitch sweep up
  if (muted) return;
  const a = ac(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter();
  o.type = 'sawtooth';
  const start = 90 + intensity * 40;
  o.frequency.setValueAtTime(start, a.currentTime);
  o.frequency.exponentialRampToValueAtTime(start * (2.2 + intensity * 0.5), a.currentTime + 0.28);
  o.frequency.exponentialRampToValueAtTime(start * 1.1, a.currentTime + 0.5);
  f.type = 'lowpass'; f.frequency.value = 900;
  g.gain.setValueAtTime(0.0001, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.09, a.currentTime + 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.52);
  o.connect(f).connect(g).connect(a.destination);
  o.start(); o.stop(a.currentTime + 0.55);
}
function windWhoosh() {
  if (muted) return;
  const a = ac(); if (!a) return;
  const dur = 0.5;
  const buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8;
  f.frequency.setValueAtTime(500, a.currentTime);
  f.frequency.exponentialRampToValueAtTime(2600, a.currentTime + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.12, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

function tireScreech() {
  // short high bandpass noise burst — the "you hit a mistake" skid
  if (muted) return;
  const a = ac(); if (!a) return;
  const dur = 0.22;
  const src = a.createBufferSource(); src.buffer = noiseBuffer(a, dur);
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6;
  f.frequency.setValueAtTime(2400, a.currentTime);
  f.frequency.exponentialRampToValueAtTime(1500, a.currentTime + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.07, a.currentTime + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(); src.stop(a.currentTime + dur);
}
function backfire() {
  // turbo backfire pop after a boost whoosh
  if (muted) return;
  const a = ac(); if (!a) return;
  const dur = 0.12;
  const src = a.createBufferSource(); src.buffer = noiseBuffer(a, dur);
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
  const g = a.createGain();
  g.gain.setValueAtTime(0.16, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(); src.stop(a.currentTime + dur);
}

export const sfx = {
  keyOk: () => tone(520 + Math.random() * 180, 0.04, 'square', 0.025),
  keyBad: () => { tone(160, 0.09, 'sawtooth', 0.05, 110); tireScreech(); },
  boost: () => { tone(300, 0.16, 'sawtooth', 0.05, 1000); windWhoosh(); setTimeout(backfire, 380); },
  nos: () => { tone(200, 0.35, 'sawtooth', 0.07, 1600); windWhoosh(); setTimeout(backfire, 300); tone(900, 0.2, 'sine', 0.05, 200); }, // NOS surge + whoosh
  count: (n = 3) => { tone(392, 0.12, 'sine', 0.08); engineRev(1); },
  go: () => { tone(784, 0.3, 'sine', 0.1); engineRev(2.2); },
  finish: () => {
    engineStop();
    // little victory fanfare: rising arpeggio + final chord swell
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.09), i * 95));
    setTimeout(() => { tone(1046, 0.5, 'triangle', 0.09); tone(1318, 0.5, 'triangle', 0.07); tone(784, 0.5, 'sine', 0.07); }, 420);
    setTimeout(backfire, 480);
  },
};
export function isMuted() { return muted; }
export function setMuted(m) {
  muted = m; saveMuted(m);
  if (m) engineStop();
}
