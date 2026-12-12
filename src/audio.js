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

// ---- continuous engine hum: pitch follows car speed ----
let engine = null; // {osc, osc2, gain, filter}
function ensureEngine() {
  if (engine || muted) return engine;
  const a = ac(); if (!a) return null;
  const osc = a.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 55;
  const osc2 = a.createOscillator(); osc2.type = 'square'; osc2.frequency.value = 28;
  const g2 = a.createGain(); g2.gain.value = 0.5;
  const filter = a.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420; filter.Q.value = 2;
  const gain = a.createGain(); gain.gain.value = 0;
  osc.connect(filter); osc2.connect(g2).connect(filter);
  filter.connect(gain).connect(a.destination);
  osc.start(); osc2.start();
  engine = { osc, osc2, gain, filter };
  return engine;
}
export function engineStart() {
  if (muted) return;
  const e = ensureEngine(); if (!e) return;
  const a = ac();
  e.gain.gain.cancelScheduledValues(a.currentTime);
  e.gain.gain.setTargetAtTime(0.055, a.currentTime, 0.15);
  e.filter.frequency.setTargetAtTime(420, a.currentTime, 0.2);
}
export function engineSet(speedNorm, boosting) {
  if (!engine) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime;
  const base = 55 + Math.max(0, Math.min(1, speedNorm)) * 165 + (boosting ? 45 : 0);
  engine.osc.frequency.setTargetAtTime(base, t, 0.08);
  engine.osc2.frequency.setTargetAtTime(base / 2, t, 0.08);
  engine.filter.frequency.setTargetAtTime(420 + speedNorm * 1400 + (boosting ? 500 : 0), t, 0.1);
  engine.gain.gain.setTargetAtTime(0.045 + speedNorm * 0.035, t, 0.1);
}
export function engineStop() {
  if (!engine) return;
  const a = ac(); const e = engine; engine = null;
  if (!a) return;
  e.gain.gain.setTargetAtTime(0, a.currentTime, 0.12);
  setTimeout(() => { try { e.osc.stop(); e.osc2.stop(); } catch {} }, 500);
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

export const sfx = {
  keyOk: () => tone(520 + Math.random() * 180, 0.04, 'square', 0.03),
  keyBad: () => tone(160, 0.09, 'sawtooth', 0.06, 110),
  boost: () => { tone(300, 0.16, 'sawtooth', 0.05, 900); windWhoosh(); },
  count: (n = 3) => { tone(392, 0.12, 'sine', 0.08); engineRev(1); },
  go: () => { tone(784, 0.25, 'sine', 0.1); engineRev(2); },
  finish: () => { engineStop(); [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'triangle', 0.08), i * 90)); },
};
export function isMuted() { return muted; }
export function setMuted(m) {
  muted = m; saveMuted(m);
  if (m) engineStop();
}
