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

export const sfx = {
  keyOk: () => tone(520 + Math.random() * 180, 0.04, 'square', 0.03),
  keyBad: () => tone(160, 0.09, 'sawtooth', 0.06, 110),
  boost: () => tone(300, 0.16, 'sawtooth', 0.05, 900),
  count: () => tone(440, 0.09, 'sine', 0.07),
  go: () => { tone(880, 0.18, 'sine', 0.09); },
  finish: () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'triangle', 0.08), i * 90)); },
};
export function isMuted() { return muted; }
export function setMuted(m) { muted = m; saveMuted(m); }
