import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRaceStats } from '../src/stats.js';

test('correct typing advances, wpm and accuracy', () => {
  let t = 0; const s = createRaceStats('hello world', () => t);
  'hello world'.split('').forEach(c => { s.typeChar(c); t += 600; }); // starts 0, finishes 6000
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
  'abcxef'.split('').forEach(c => s.typeChar(c)); // x wrong at index 3 (expects d), then e,f correct
  const snap = s.snapshot(0);
  assert.equal(snap.bestStreak, 3); assert.equal(snap.streak, 2);
});

test('multi-char / modifier input is ignored, not counted', () => {
  const s = createRaceStats('ab', () => 0);
  assert.equal(s.typeChar('Shift').correct, false);
  assert.equal(s.typeChar('').correct, false);
  const snap = s.snapshot(0);
  assert.equal(snap.index, 0); assert.equal(snap.accuracy, 1);
});

test('corrected mistake restores accuracy to 1 (car finish glitch regression)', () => {
  let t = 0; const s = createRaceStats('hello world', () => t);
  s.typeChar('x'); // wrong first char
  s.backspace();   // undo it
  'hello world'.split('').forEach(c => { s.typeChar(c); t += 600; });
  const snap = s.snapshot(t);
  assert.equal(snap.accuracy, 1);
  assert.equal(snap.mistakes, 0);
  assert.equal(snap.progress, 1);
  assert.equal(snap.finished, true);
});

test('backspace does not farm streak (fix does not double-count)', () => {
  const s = createRaceStats('abcdef', () => 0);
  for (let i = 0; i < 5; i++) { s.typeChar('a'); s.backspace(); }
  assert.equal(s.snapshot(0).streak, 0);
  assert.equal(s.snapshot(0).bestStreak, 1);
});

test('pause before first keystroke does not zero elapsed', () => {
  let t = 0; const s = createRaceStats('hello world', () => t);
  s.pause(); t = 5000; s.resume();
  'hello world'.split('').forEach(c => { s.typeChar(c); t += 500; });
  const snap = s.snapshot(t);
  assert.ok(snap.elapsedMs > 4000, `elapsed ${snap.elapsedMs}`);
  assert.ok(snap.wpm > 15, `wpm ${snap.wpm}`);
});

test('rolling wpm decays when typing stops', () => {
  let t = 0; const s = createRaceStats('a'.repeat(50), () => t);
  for (let i = 0; i < 25; i++) { t = i * 100; s.typeChar('a'); } // fast burst
  assert.ok(s.snapshot(2400).rollingWpm > 50);
  assert.ok(s.snapshot(2400 + 10000).rollingWpm < 5); // window passed
});
